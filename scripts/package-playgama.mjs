/**
 * Reproducible Playgama HTML5 ZIP Packager & Validator.
 *
 * Builds `dist-playgama/` using `vite.playgama.config.ts`, copies the minimal
 * official `playgama-bridge-config.json`, strips unwanted dotfiles/placeholders,
 * produces `releases/secret-agent-playgama.zip` with `index.html` at ZIP root,
 * and validates Playgama archive requirements locally.
 *
 * Does NOT upload anywhere or touch production.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'dist-playgama');
const CONFIG_SRC = path.join(ROOT, 'playgama', 'playgama-bridge-config.json');
const RELEASES_DIR = path.join(ROOT, 'releases');
const ZIP_PATH = path.join(RELEASES_DIR, 'secret-agent-playgama.zip');
const MAX_ARCHIVE_BYTES = 300 * 1024 * 1024; // 300 MB Playgama limit

function walkFiles(dir, base = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, base));
    } else {
      results.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') });
    }
  }
  return results;
}

console.log('1. Building Playgama HTML5 bundle into dist-playgama/...');
execFileSync('npx', ['vite', 'build', '--config', 'vite.playgama.config.ts'], {
  cwd: ROOT,
  stdio: 'inherit',
});

console.log('2. Copying playgama-bridge-config.json & stripping unwanted files...');
fs.copyFileSync(CONFIG_SRC, path.join(OUT_DIR, 'playgama-bridge-config.json'));

for (const file of walkFiles(OUT_DIR)) {
  const name = path.basename(file.full);
  if (name === '.DS_Store' || name === '.gitkeep' || name.endsWith('.map')) {
    fs.rmSync(file.full, { force: true });
  }
}
// Keep Playgama ZIP lean by excluding large self-hosted masterclass videos
const videosOut = path.join(OUT_DIR, 'videos');
if (fs.existsSync(videosOut)) {
  fs.rmSync(videosOut, { recursive: true, force: true });
}

console.log('3. Inspecting build files & validating Playgama archive rules...');
const files = walkFiles(OUT_DIR);
const relPaths = files.map((f) => f.rel);
const totalUnpackedBytes = files.reduce((sum, f) => sum + fs.statSync(f.full).size, 0);

const required = ['index.html', 'playgama-bridge.js', 'playgama-bridge-config.json'];
for (const req of required) {
  if (!relPaths.includes(req)) {
    throw new Error(`Missing required archive root file: ${req}`);
  }
}

// Verify Latin-only printable ASCII filenames
for (const rel of relPaths) {
  if (!/^[a-zA-Z0-9._\-/]+$/.test(rel)) {
    throw new Error(`Non-Latin or unsafe filename detected in archive: ${rel}`);
  }
  if (/\.(env|ts|tsx|md|map)$/.test(rel) || rel.includes('test-results') || rel.includes('.DS_Store')) {
    throw new Error(`Forbidden file detected in archive: ${rel}`);
  }
}

// Verify config is valid JSON
JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'playgama-bridge-config.json'), 'utf-8'));

// Verify index.html uses relative paths (no root-leading /assets or /logo.svg)
const indexHtml = fs.readFileSync(path.join(OUT_DIR, 'index.html'), 'utf-8');
if (/(src|href)=["']\/(assets|logo\.svg|playgama-bridge\.js)/.test(indexHtml)) {
  throw new Error('Absolute root-relative asset path detected in dist-playgama/index.html');
}
if (!indexHtml.includes('./playgama-bridge.js')) {
  throw new Error('Expected bundled ./playgama-bridge.js script reference in dist-playgama/index.html');
}

// Size check
if (totalUnpackedBytes > MAX_ARCHIVE_BYTES) {
  throw new Error(`Archive exceeds 300 MB Playgama limit: ${totalUnpackedBytes} bytes`);
}

console.log('4. Creating ZIP archive with index.html at root...');
fs.mkdirSync(RELEASES_DIR, { recursive: true });
if (fs.existsSync(ZIP_PATH)) {
  fs.rmSync(ZIP_PATH, { force: true });
}
execFileSync('zip', ['-r', '-X', ZIP_PATH, '.'], { cwd: OUT_DIR, stdio: 'inherit' });

console.log('5. Verifying ZIP integrity & root contents...');
execFileSync('unzip', ['-t', ZIP_PATH], { stdio: 'inherit' });
const zipList = execFileSync('unzip', ['-Z1', ZIP_PATH], { encoding: 'utf-8' })
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);

if (!zipList.includes('index.html')) {
  throw new Error('index.html is not at the root of the ZIP archive');
}

const zipBytes = fs.statSync(ZIP_PATH).size;
console.log('\n=== PLAYGAMA ARCHIVE SUMMARY ===');
console.log(`Archive:        ${path.relative(ROOT, ZIP_PATH)}`);
console.log(`Files:          ${files.length}`);
console.log(`Unpacked size:  ${(totalUnpackedBytes / 1024).toFixed(2)} KB`);
console.log(`ZIP size:       ${(zipBytes / 1024).toFixed(2)} KB (${((zipBytes / MAX_ARCHIVE_BYTES) * 100).toFixed(3)}% of 300 MB limit)`);
console.log('Root index:     index.html (OK)');
console.log('File list:');
for (const f of files.sort((a, b) => a.rel.localeCompare(b.rel))) {
  console.log(`  - ${f.rel} (${(fs.statSync(f.full).size / 1024).toFixed(2)} KB)`);
}
