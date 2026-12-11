// `themegraft` command line. Thin over @themegraft/core and @themegraft/extract: no theme logic here.
import { readFile, writeFile } from 'node:fs/promises';
import {
  AXES,
  AXIS_NAMES,
  axesCss,
  axisAttribute,
  checkContrast,
  compileCss,
  resolveTheme,
  validateTheme,
  type ThemeIssue,
} from '@themegraft/core';
import { OFFICIAL_THEMES } from '@themegraft/core/themes';
import {
  summarizeExtraction,
  ExtractError,
  extractFromImage,
  extractFromUrl,
  type ExtractResult,
} from '@themegraft/extract';
import { Command, CommanderError, InvalidArgumentError } from 'commander';
import pkg from '../package.json' with { type: 'json' };

/** Exit codes: 0 success, 1 the work failed (invalid theme, extraction error), 2 bad usage. */
export const EXIT = { ok: 0, failed: 1, usage: 2 } as const;

export interface Io {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const processIo: Io = {
  stdout: (t) => process.stdout.write(t),
  stderr: (t) => process.stderr.write(t),
};

/** Thrown inside commands for an expected failure; `run` prints it without a stack. */
class CliError extends Error {}

async function readJson(file: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    throw new CliError(`Cannot read "${file}".`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new CliError(`"${file}" is not valid JSON: ${(error as Error).message}`);
  }
}

/** Official themes, so `extends: ["minimal"]` resolves. */
const themes = Object.values(OFFICIAL_THEMES);

/** An official theme by id, or a theme file. */
const readTheme = async (source: string) => OFFICIAL_THEMES[source] ?? readJson(source);

const issueLine = (i: ThemeIssue) => `  ${i.path || '(root)'}: ${i.message} [${i.code}]\n`;

/** Strips `.json` so siblings (`x.report.json`, `x.png`) sit next to `x.json`. */
const stem = (file: string) => file.replace(/\.json$/i, '');

/** A URL has a scheme; a Windows path like `C:\x.png` does not count as one. */
const isUrl = (source: string) =>
  /^[a-z][a-z0-9+.-]+:/i.test(source) && !/^[a-z]:[\\/]/i.test(source);

function summary(result: ExtractResult, written: string[]): string {
  const lines = [
    ...summarizeExtraction(result),
    ...(written.length ? [`Wrote ${written.join(', ')}`] : []),
  ];
  return `${lines.join('\n')}\n`;
}

/** Builds the program; `io` receives all output. */
export function createProgram(io: Io, setCode: (code: number) => void): Command {
  const program = new Command()
    .name('themegraft')
    .description(
      'ThemeGraft: validate, build and check themes, or extract one from a website or an image.',
    )
    .version(pkg.version)
    .exitOverride()
    .configureOutput({ writeOut: io.stdout, writeErr: io.stderr });

  program
    .command('validate')
    .description('Check a theme file against the ThemeGraft contract.')
    .argument('<theme>', 'theme JSON file')
    .action(async (file: string) => {
      const result = validateTheme(await readJson(file), { themes });
      for (const w of result.warnings) io.stderr(`warning${issueLine(w)}`);
      if (!result.ok) {
        io.stderr(`${file} is not a valid theme (${result.errors.length} error(s)):\n`);
        for (const e of result.errors) io.stderr(issueLine(e));
        setCode(EXIT.failed);
        return;
      }
      io.stdout(`${file} is a valid theme.\n`);
    });

  program
    .command('build')
    .description('Compile a theme file to CSS custom properties (--tg-*).')
    .argument('<theme>', 'theme JSON file')
    .option('-o, --out <file>', 'write the CSS to this file instead of stdout')
    .action(async (file: string, opts: { out?: string }) => {
      const theme = await readJson(file);
      const result = validateTheme(theme, { themes });
      if (!result.ok) {
        io.stderr(`${file} is not a valid theme; run "themegraft validate ${file}" for details.\n`);
        for (const e of result.errors) io.stderr(issueLine(e));
        setCode(EXIT.failed);
        return;
      }
      const css = compileCss(resolveTheme(theme, { themes }));
      if (opts.out) {
        await writeFile(opts.out, css);
        io.stderr(`Wrote ${opts.out}\n`);
      } else io.stdout(css);
    });

  program
    .command('themes')
    .description('List the official themes (ids work in "contrast" and in "extends").')
    .action(() => {
      for (const t of themes) {
        const m = t.$extensions['dev.themegraft'];
        io.stdout(
          `${m.id.padEnd(12)}${m.name.padEnd(12)}${m.modes.join('/').padEnd(12)}${t.$description ?? ''}\n`,
        );
      }
    });

  program
    .command('axes')
    .description(
      'List the customization axes (data-tg-<axis>="<preset>"), or write their stylesheet with --css.',
    )
    .option('--css', 'print the axes stylesheet (same as @themegraft/core/axes.css)')
    .option('-o, --out <file>', 'with --css, write the stylesheet to this file')
    .action(async (opts: { css?: boolean; out?: string }) => {
      if (opts.css) {
        const css = axesCss();
        if (opts.out) {
          await writeFile(opts.out, css);
          io.stderr(`Wrote ${opts.out}\n`);
        } else io.stdout(css);
        return;
      }
      for (const axis of AXIS_NAMES) {
        const values = Object.keys(AXES[axis].values).join(' | ');
        io.stdout(`${axis.padEnd(9)}${axisAttribute(axis).padEnd(17)}${values}\n`);
      }
    });

  program
    .command('contrast')
    .description('Check the contract colour pairs against WCAG 2.2 AA in every mode.')
    .argument('<theme>', 'theme JSON file, or an official theme id')
    .action(async (source: string) => {
      const theme = await readTheme(source);
      const result = validateTheme(theme, { themes });
      if (!result.ok) {
        io.stderr(
          `${source} is not a valid theme; run "themegraft validate ${source}" for details.\n`,
        );
        setCode(EXIT.failed);
        return;
      }
      const checks = checkContrast(resolveTheme(theme, { themes }));
      for (const c of checks) {
        const ratio = c.ratio === undefined ? c.missing : `${c.ratio.toFixed(2)}:1 (min ${c.min})`;
        io.stdout(
          `${c.pass ? 'pass' : 'FAIL'}  ${c.mode.padEnd(7)}${`${c.foreground} on ${c.background}`.padEnd(52)}${ratio}\n`,
        );
      }
      const failed = checks.filter((c) => !c.pass).length;
      if (failed) {
        io.stderr(`${failed} of ${checks.length} pair(s) fail WCAG 2.2 AA.\n`);
        setCode(EXIT.failed);
      } else io.stderr(`All ${checks.length} pairs pass WCAG 2.2 AA.\n`);
    });

  program
    .command('extract')
    .description('Generate a theme from a website (http/https URL) or an image (PNG/JPEG).')
    .argument('<source>', 'https://… URL or image file')
    .option('-o, --out <file>', 'write the theme here; the report and screenshot go next to it')
    .option('--name <name>', 'theme name (default: page title or "Extracted")')
    .option('--dark', 'also render the page with prefers-color-scheme: dark and use its colours')
    .option('--ai', 'refine with AI vision when ANTHROPIC_API_KEY is set (skipped otherwise)')
    .addHelpText(
      'after',
      "\nCopying another organisation's visual identity can infringe its rights; using the result is your responsibility.",
    )
    .option('--timeout <ms>', 'page load timeout in milliseconds', (v) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0)
        throw new InvalidArgumentError('Expected a positive integer.');
      return n;
    })
    .action(
      async (
        source: string,
        opts: { out?: string; name?: string; dark?: boolean; ai?: boolean; timeout?: number },
      ) => {
        const common = { ...(opts.name ? { name: opts.name } : {}), ai: !!opts.ai };
        const result = isUrl(source)
          ? await extractFromUrl(source, {
              ...common,
              dark: !!opts.dark,
              ...(opts.timeout ? { timeoutMs: opts.timeout } : {}),
            })
          : await extractFromImage(source, common);
        const json = `${JSON.stringify(result.theme, null, 2)}\n`;
        const written: string[] = [];
        if (opts.out) {
          const reportFile = `${stem(opts.out)}.report.json`;
          await writeFile(opts.out, json);
          await writeFile(reportFile, `${JSON.stringify(result.report, null, 2)}\n`);
          written.push(opts.out, reportFile);
          if (result.screenshot) {
            await writeFile(`${stem(opts.out)}.png`, result.screenshot);
            written.push(`${stem(opts.out)}.png`);
          }
        } else io.stdout(json);
        io.stderr(summary(result, written));
      },
    );

  return program;
}

/** Runs the CLI with `argv` (without `node` and the script); resolves to the exit code. */
export async function run(argv: string[], io: Io = processIo): Promise<number> {
  let code: number = EXIT.ok;
  const program = createProgram(io, (c) => (code = c));
  try {
    await program.parseAsync(argv, { from: 'user' });
    return code;
  } catch (error) {
    if (error instanceof CommanderError) {
      // Help and version end with code 0; any other parse error is bad usage.
      return error.exitCode === 0 ? EXIT.ok : EXIT.usage;
    }
    if (error instanceof CliError || error instanceof ExtractError) {
      io.stderr(`Error: ${error.message}\n`);
      return EXIT.failed;
    }
    io.stderr(`Unexpected error: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT.failed;
  }
}
