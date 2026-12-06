// Run the playground (5180) and docs (5181) dev servers under the user's launchd, outside any
// terminal's process tree. Usage: node tooling/scripts/dev-servers.mjs up|down|status
// See tooling/dev-server/README.md for why (nohup/setsid do not survive a terminal being closed).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const home = join(homedir(), '.themegraft');
const plistDir = join(home, 'launchd');
const logDir = join(home, 'logs');
const uid = process.getuid();
const domain = `gui/${uid}`;
const nodeBin = dirname(process.execPath); // the Node that ran this script (engines-checked)

const servers = [
  {
    name: 'playground',
    label: 'dev.themegraft.playground',
    port: 5180,
    dir: 'apps/playground',
    // plain `vite` dev: includes the /api/extract middleware (website → theme).
  },
  {
    name: 'docs',
    label: 'dev.themegraft.docs',
    port: 5181,
    dir: 'apps/docs',
  },
];

const plist = (s) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${s.label}</string>
  <key>ProgramArguments</key><array><string>${process.execPath}</string><string>${join(repo, 'tooling/dev-server/run.mjs')}</string><string>${s.name}</string></array>
  <key>WorkingDirectory</key><string>${join(repo, s.dir)}</string>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>${nodeBin}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>5</integer>
  <key>StandardOutPath</key><string>${join(logDir, s.name)}.log</string>
  <key>StandardErrorPath</key><string>${join(logDir, s.name)}.log</string>
</dict></plist>
`;

const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
const loaded = (label) => sh('launchctl', ['print', `${domain}/${label}`]).status === 0;
const listener = (port) =>
  sh('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpc'])
    .stdout.trim()
    .replace(/\n/g, ' ');
const http = (port) =>
  sh('curl', [
    '-s',
    '-o',
    '/dev/null',
    '-m',
    '5',
    '-w',
    '%{http_code}',
    `http://127.0.0.1:${port}/`,
  ]).stdout || '000';

function up() {
  mkdirSync(plistDir, { recursive: true });
  mkdirSync(logDir, { recursive: true });
  for (const s of servers) {
    if (loaded(s.label)) {
      console.log(`${s.label}: already loaded (run dev:down first to reload)`);
      continue;
    }
    const busy = listener(s.port);
    if (busy) {
      console.error(`Port ${s.port} is in use by another process (${busy}). Free it, then retry.`);
      process.exitCode = 1;
      continue;
    }
    const file = join(plistDir, `${s.label}.plist`);
    writeFileSync(file, plist(s));
    execFileSync('launchctl', ['bootstrap', domain, file]);
    console.log(`${s.label}: started on http://localhost:${s.port}/ (logs: ${logDir})`);
  }
}

function down() {
  for (const s of servers) {
    if (loaded(s.label)) sh('launchctl', ['bootout', `${domain}/${s.label}`]);
    rmSync(join(plistDir, `${s.label}.plist`), { force: true });
    console.log(`${s.label}: stopped`);
  }
}

function status() {
  let bad = false;
  for (const s of servers) {
    const code = http(s.port);
    const pid = /pid = (\d+)/.exec(sh('launchctl', ['print', `${domain}/${s.label}`]).stdout)?.[1];
    console.log(
      `${s.label}  launchd=${loaded(s.label) ? 'loaded' : 'not loaded'}  pid=${pid ?? '-'}  http://localhost:${s.port}/ -> ${code}`,
    );
    if (code !== '200') bad = true;
  }
  process.exitCode = bad ? 1 : 0;
}

const cmd = { up, down, status }[process.argv[2] ?? ''];
if (!cmd) {
  console.error('Usage: dev-servers.mjs up|down|status');
  process.exit(2);
}
cmd();
