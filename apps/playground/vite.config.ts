import type { IncomingMessage } from 'node:http';
import { antiFlashSnippet } from '@themegraft/core/snippet';
import { ExtractError, extractFromUrl, summarizeExtraction } from '@themegraft/extract';
import { defineConfig, type Connect } from 'vite';

// Must match the createRuntime options in src/main.ts.
const snippet = antiFlashSnippet({
  defaultTheme: 'minimal',
  defaultMode: 'system',
  themes: ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism', 'custom'],
  customTheme: true,
  axes: true,
  urlParam: 'tg', // shared links (ADR 0023); same name as createSettings in src/main.ts
});

/**
 * `POST ./api/extract` `{ url, dark }` for the "Generate from image or website" panel. Only the
 * dev and preview servers have it; the static build shows the CLI command instead (ADR 0016).
 * Local tool: localhost pages are allowed, like the CLI; other sites cannot call it (same origin).
 */
const extractApi: Connect.NextHandleFunction = (req, res, next) => {
  if (req.url?.split('?')[0]?.endsWith('/api/extract') !== true) return next();
  const reply = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };
  const site = req.headers['sec-fetch-site'];
  if (req.method !== 'POST' || (site !== undefined && site !== 'same-origin')) {
    return reply(403, { error: 'Only same-origin POST requests are accepted.' });
  }
  void readJson(req)
    .then(async (body) => {
      const { url, dark } = (body ?? {}) as { url?: unknown; dark?: unknown };
      if (typeof url !== 'string') return reply(400, { error: 'Give a url.' });
      const result = await extractFromUrl(url, { dark: dark === true });
      reply(200, { ...result, screenshot: undefined, summary: summarizeExtraction(result) });
    })
    .catch((error: unknown) =>
      reply(error instanceof ExtractError ? 422 : 500, {
        error: error instanceof Error ? error.message.split('\n')[0] : String(error),
      }),
    );
};

function readJson(req: IncomingMessage): Promise<unknown> {
  return new Promise((done, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > 10_000) {
        fail(new ExtractError('Request body too large.'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        done(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        fail(new ExtractError('Request body is not JSON.'));
      }
    });
    req.on('error', fail);
  });
}

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'themegraft-snippet',
      transformIndexHtml: (html) =>
        html.replace('<!--themegraft-snippet-->', `<script>${snippet}</script>`),
    },
    {
      name: 'themegraft-extract-api',
      configureServer: (server) => void server.middlewares.use(extractApi),
      configurePreviewServer: (server) => void server.middlewares.use(extractApi),
    },
  ],
});
