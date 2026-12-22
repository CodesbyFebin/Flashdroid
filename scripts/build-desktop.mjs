#!/usr/bin/env node
/* Builds the downloadable desktop bundles into dist-desktop/:
   - Flashdroid-Windows-v4.1.0.zip   launcher + app (needs Node on the machine)
   - Flashdroid-macOS-v4.1.0.zip     launcher + .app builder + app
   - Flashdroid-Linux-v4.1.0.zip     launcher + .desktop + install.sh + app
   - Flashdroid-AllOS-v4.1.0.zip     everything above + the Electron project + source
   Run from the repo root: node scripts/build-desktop.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist-desktop');
const STAGE = path.join(OUT, '.stage');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

const rm = (p) => fs.rmSync(p, { recursive: true, force: true });
const mkdir = (p) => fs.mkdirSync(p, { recursive: true });
const copy = (from, to) => {
  const st = fs.statSync(from);
  if (st.isDirectory()) {
    mkdir(to);
    for (const e of fs.readdirSync(from)) copy(path.join(from, e), path.join(to, e));
  } else {
    mkdir(path.dirname(to));
    fs.copyFileSync(from, to);
    fs.chmodSync(to, st.mode);
  }
};

function requireBuilt() {
  const missing = [];
  if (!fs.existsSync(path.join(ROOT, 'web-app', 'dist', 'index.html'))) missing.push('web-app/dist (npm run build:ui)');
  if (
    !fs.existsSync(path.join(ROOT, 'web', 'dist')) ||
    !fs.readdirSync(path.join(ROOT, 'web', 'dist')).some((f) => f.startsWith('flashdroid-legacy'))
  ) {
    missing.push('web/dist single-file build (npm run build:legacy)');
  }
  if (missing.length) {
    console.error('missing build output:\n  - ' + missing.join('\n  - ') + '\nrun: npm run build');
    process.exit(1);
  }
}

/* the app payload every bundle carries: server + both UIs + docs */
function stageApp(dest) {
  mkdir(dest);
  copy(path.join(ROOT, 'server'), path.join(dest, 'server'));
  copy(path.join(ROOT, 'docs', 'firmware-lab'), path.join(dest, 'docs', 'firmware-lab'));
  copy(path.join(ROOT, 'flashforge'), path.join(dest, 'flashforge'));
  copy(path.join(ROOT, 'web-app', 'dist'), path.join(dest, 'web-app', 'dist'));
  copy(path.join(ROOT, 'web'), path.join(dest, 'web'));
  for (const f of ['package.json', 'README.md', 'AUDIT.md', 'LICENSE']) {
    if (fs.existsSync(path.join(ROOT, f))) copy(path.join(ROOT, f), path.join(dest, f));
  }
  rm(path.join(dest, 'web', 'parts'));
  rm(path.join(dest, 'web', 'dist', '.check.js'));
}

function writeReadme(dir, os) {
  const needs =
    os === 'AllOS'
      ? 'This bundle also contains the Electron project (desktop/electron) and the full source.'
      : 'This launcher needs Node.js 22.15+ installed (https://nodejs.org). The Electron build in the All-OS ZIP does not.';
  fs.writeFileSync(
    path.join(dir, 'READ-ME-FIRST.txt'),
    `FLASHDROID v${VERSION} — ${os}
${'='.repeat(40)}

${needs}

Layout
  app/          the local backend + both UIs (do not move files out of it)
  launchers     one per platform (see below)
  icons/        app icons (png / ico / icns)

Windows   double-click Flashdroid.bat
macOS     double-click Flashdroid.command  (right-click -> Open the first time)
          or run make-app-bundle.sh to get Flashdroid.app
Linux     ./launch.sh   (or ./install.sh for an app-menu entry)
          ./launch.sh --no-window  starts only the backend

The app opens at http://127.0.0.1:8756 in a Chrome/Edge app window.
Close the launcher window / console to stop the backend.

Everything is local: the backend binds 127.0.0.1, records and receipts stay in
app/data/, and nothing is uploaded.
`,
  );
}

function zip(dir, zipName) {
  const target = path.join(OUT, zipName);
  rm(target);
  execFileSync('zip', ['-r', '-q', '-9', target, path.basename(dir)], { cwd: path.dirname(dir) });
  const kb = (fs.statSync(target).size / 1024).toFixed(0);
  console.log(`  ${zipName}  (${kb} KB)`);
  return target;
}

requireBuilt();
rm(OUT);
mkdir(STAGE);

console.log(`building desktop bundles for v${VERSION}`);

/* ---------------- Windows ---------------- */
{
  const root = path.join(STAGE, `Flashdroid-Windows-v${VERSION}`);
  stageApp(path.join(root, 'app'));
  copy(path.join(ROOT, 'desktop', 'windows'), root);
  copy(path.join(ROOT, 'desktop', 'icons'), path.join(root, 'icons'));
  writeReadme(root, 'Windows');
  zip(root, `Flashdroid-Windows-v${VERSION}.zip`);
}

/* ---------------- macOS ---------------- */
{
  const root = path.join(STAGE, `Flashdroid-macOS-v${VERSION}`);
  stageApp(path.join(root, 'app'));
  copy(path.join(ROOT, 'desktop', 'macos'), root);
  copy(path.join(ROOT, 'desktop', 'icons'), path.join(root, 'icons'));
  writeReadme(root, 'macOS');
  zip(root, `Flashdroid-macOS-v${VERSION}.zip`);
}

/* ---------------- Linux ---------------- */
{
  const root = path.join(STAGE, `Flashdroid-Linux-v${VERSION}`);
  stageApp(path.join(root, 'app'));
  copy(path.join(ROOT, 'desktop', 'linux'), root);
  copy(path.join(ROOT, 'desktop', 'icons'), path.join(root, 'icons'));
  writeReadme(root, 'Linux');
  zip(root, `Flashdroid-Linux-v${VERSION}.zip`);
}

/* ---------------- All OS + source ---------------- */
{
  const root = path.join(STAGE, `Flashdroid-AllOS-v${VERSION}`);
  stageApp(path.join(root, 'app'));
  copy(path.join(ROOT, 'desktop'), path.join(root, 'desktop'));
  copy(path.join(ROOT, 'scripts'), path.join(root, 'scripts'));
  copy(path.join(ROOT, 'tests'), path.join(root, 'tests'));
  copy(path.join(ROOT, 'web-app', 'src'), path.join(root, 'web-app', 'src'));
  for (const f of [
    'package.json',
    'README.md',
    'AUDIT.md',
    'LICENSE',
    'web-app/package.json',
    'web-app/vite.config.ts',
    'web-app/tailwind.config.js',
    'web-app/postcss.config.js',
    'web-app/tsconfig.json',
    'web-app/index.html',
    'web-app/src/index.css',
  ]) {
    const src = path.join(ROOT, f);
    if (fs.existsSync(src)) copy(src, path.join(root, f));
  }
  copy(path.join(ROOT, 'web-app', 'dist'), path.join(root, 'web-app', 'dist'));
  copy(path.join(ROOT, 'docs'), path.join(root, 'docs'));
  copy(path.join(ROOT, 'flashforge'), path.join(root, 'flashforge'));
  copy(path.join(ROOT, 'server'), path.join(root, 'server'));
  copy(path.join(ROOT, 'web', 'parts'), path.join(root, 'web', 'parts'));
  for (const f of ['package-lock.json', 'web-app/package-lock.json', 'scripts/build-flashforge.mjs'])
    copy(path.join(ROOT, f), path.join(root, f));
  writeReadme(root, 'AllOS');
  zip(root, `Flashdroid-AllOS-v${VERSION}.zip`);
}

/* Static hosting archive: no backend, no data directory, no device credentials. */
const staticRoot = path.join(STAGE, 'hostinger');
copy(path.join(ROOT, 'flashforge', 'public'), path.join(staticRoot, 'public_html'));
const staticZip = path.join(OUT, `Flashdroid-Firmware-Lab-Hostinger-v${VERSION}.zip`);
execFileSync('zip', ['-r', '-q', '-9', staticZip, 'public_html'], { cwd: staticRoot });
const standalone = `Flashdroid-Firmware-Lab-Standalone-v${VERSION}.html`;
copy(
  path.join(ROOT, 'flashforge', 'dist', 'FlashForge-Ultimate-2.0-Standalone-HTML5.html'),
  path.join(OUT, standalone),
);

/* ---------------- checksums ---------------- */
const files = fs
  .readdirSync(OUT)
  .filter((f) => f.endsWith('.zip') || f.endsWith('.html'))
  .sort();
const sums = files
  .map((f) => {
    const hash = execFileSync('sha256sum', [path.join(OUT, f)], { encoding: 'utf8' }).split(' ')[0];
    return `${hash}  ${f}`;
  })
  .join('\n');
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), sums + '\n');

rm(STAGE);
console.log('\nSHA256SUMS.txt');
console.log(sums);
console.log(`\nwritten to ${path.relative(ROOT, OUT)}/`);
