#!/usr/bin/env node
/* Build the single-file UI from web/parts into web/dist/.
   The parts are plain scripts concatenated inside one <script> tag — the same
   layout the project used before, kept so the whole UI stays one portable file. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PARTS = path.join(ROOT, 'web', 'parts');
const DIST = path.join(ROOT, 'web', 'dist');
const OUT = path.join(DIST, 'flashdroid-legacy-4.0.html');

const ORDER = [
  'ff_01_head.js',
  'ff_02_data.js',
  'ff_03_utils.js',
  'ff_04_net.js',
  'ff_05_sim.js',
  'ff_06_gates.js',
  'ff_07_render.js',
  'ff_08_sections1.js',
  'ff_09_sections2.js',
  'ff_10_sections3.js',
  'ff_11_init.js',
  'ff_12_ios.js',
  'ff_13_server.js',
  'ff_14_flash.js',
  'ff_15_packages.js',
  'ff_16_matrix.js',
];

const build = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

let html = '';
for (const f of ORDER) {
  const p = path.join(PARTS, f);
  if (!fs.existsSync(p)) throw new Error('missing part: ' + f);
  html += fs.readFileSync(p, 'utf8');
  if (!html.endsWith('\n')) html += '\n';
}
html += '\n</script>\n</body>\n</html>\n';

html = html
  .replaceAll('__FF_BUILD__', build)
  .replaceAll('__FF_VERSION__', version);

fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(OUT, html);

/* Syntax-check the script body the same way the browser will parse it. */
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) throw new Error('no <script> block found in the assembled file');
const tmp = path.join(DIST, '.check.js');
fs.writeFileSync(tmp, m[1]);
try {
  execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
  console.log('script body: syntax OK');
} finally {
  fs.unlinkSync(tmp);
}

console.log(`built ${path.relative(ROOT, OUT)} · ${(html.length / 1024).toFixed(1)} KB · v${version} · ${build}`);
