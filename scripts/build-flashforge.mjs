import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const forge = path.join(root, 'flashforge');
execFileSync(process.execPath, ['build.mjs'], { cwd: forge, stdio: 'inherit' });
const dest = path.join(root, 'docs', 'firmware-lab');
mkdirSync(dest, { recursive: true });
for (const file of ['index.html', 'icon.svg', 'manifest.webmanifest', 'sw.js']) {
  cpSync(path.join(forge, 'public', file), path.join(dest, file));
}
