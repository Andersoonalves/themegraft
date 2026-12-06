// Fails if a required governance/config file is missing (roadmap criterion 15).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED_FILES = [
  'LICENSE',
  'README.md',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  'GOVERNANCE.md',
  '.changeset/config.json',
  '.github/workflows/ci.yml',
  '.github/workflows/release.yml',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/bug.yml',
  '.github/ISSUE_TEMPLATE/feature.yml',
];

export function missingFiles(root, files = REQUIRED_FILES) {
  return files.filter((f) => !existsSync(resolve(root, f)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), '../../..');
  const missing = missingFiles(root);
  if (missing.length > 0) {
    console.error(`Missing required files:\n${missing.map((f) => `  - ${f}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`OK: all ${REQUIRED_FILES.length} required repo files present.`);
}
