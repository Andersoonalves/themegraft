#!/usr/bin/env node
// `themegraft-mcp`: the ThemeGraft MCP server on stdio. stdout carries the protocol only;
// messages for people go to stderr.
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import pkg from '../package.json' with { type: 'json' };
import { createServer } from './index.js';

const HELP = `Usage: themegraft-mcp [options]

ThemeGraft MCP server (stdio). Read-only and offline unless flags below allow more.

Options:
  --root <dir>              folder for image paths and written files (default: current folder)
  --allow-write             let tools write files, only inside --root
  --allow-network           let extract_theme_from_url open web pages
  --allow-private-network   also allow localhost and private addresses (off: SSRF guard)
  --timeout <ms>            page load timeout for URL extraction (default 30000)
  -h, --help                show this help
  -v, --version             show the version
`;

let args;
try {
  args = parseArgs({
    options: {
      root: { type: 'string' },
      'allow-write': { type: 'boolean' },
      'allow-network': { type: 'boolean' },
      'allow-private-network': { type: 'boolean' },
      timeout: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  }).values;
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n\n${HELP}`);
  process.exit(2);
}
if (args.help) {
  process.stdout.write(HELP);
  process.exit(0);
}
if (args.version) {
  process.stdout.write(`${pkg.version}\n`);
  process.exit(0);
}
const timeoutMs = args.timeout === undefined ? undefined : Number(args.timeout);
if (timeoutMs !== undefined && (!Number.isInteger(timeoutMs) || timeoutMs <= 0)) {
  process.stderr.write('--timeout must be a positive integer.\n');
  process.exit(2);
}

const server = createServer({
  ...(args.root ? { root: args.root } : {}),
  allowWrite: !!args['allow-write'],
  allowNetwork: !!args['allow-network'],
  allowPrivateNetwork: !!args['allow-private-network'],
  ...(timeoutMs ? { timeoutMs } : {}),
});
await server.connect(new StdioServerTransport());
process.stderr.write(
  `themegraft-mcp ${pkg.version} ready on stdio (write: ${args['allow-write'] ? 'on' : 'off'}, network: ${args['allow-network'] ? (args['allow-private-network'] ? 'on, private allowed' : 'on, public only') : 'off'}).\n`,
);
