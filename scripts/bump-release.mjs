/**
 * Central Release Bumper
 *
 * Updates version metadata across:
 *   - package.json
 *   - public/version.json
 *   - src/config/release.ts
 *   - public/sw.js (cache version key)
 *
 * Usage:
 *   node scripts/bump-release.mjs 0.5.1 "Bug fixes and smoother audio"
 */

import fs from 'node:fs';
import path from 'node:path';

const [, , nextVersion, note] = process.argv;
if (!nextVersion || !/^\d+\.\d+\.\d+$/.test(nextVersion)) {
  console.error('Usage: node scripts/bump-release.mjs <major.minor.patch> ["release note"]');
  process.exit(1);
}

const ROOT = process.cwd();
const today = new Date().toISOString().slice(0, 10);

// 1. package.json
const pkgPath = path.join(ROOT, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

// 2. public/version.json
const verPath = path.join(ROOT, 'public', 'version.json');
const ver = JSON.parse(fs.readFileSync(verPath, 'utf-8'));
ver.currentVersion = nextVersion;
ver.latestVersion = nextVersion;
ver.releaseDate = today;
if (note) {
  ver.updateMessage = note;
  ver.releaseNotes = [note, ...(Array.isArray(ver.releaseNotes) ? ver.releaseNotes.slice(0, 3) : [])];
}
fs.writeFileSync(verPath, JSON.stringify(ver, null, 2) + '\n', 'utf-8');

// 3. src/config/release.ts
const relPath = path.join(ROOT, 'src', 'config', 'release.ts');
let rel = fs.readFileSync(relPath, 'utf-8');
rel = rel.replace(/export const APP_VERSION = '[^']+';/, `export const APP_VERSION = '${nextVersion}';`);
rel = rel.replace(/releaseDate: '[^']+',/, `releaseDate: '${today}',`);
fs.writeFileSync(relPath, rel, 'utf-8');

// 4. public/sw.js cache version
const swPath = path.join(ROOT, 'public', 'sw.js');
let sw = fs.readFileSync(swPath, 'utf-8');
sw = sw.replace(/const CACHE_VERSION = 'secret-agent-v[^']+';/, `const CACHE_VERSION = 'secret-agent-v${nextVersion}';`);
fs.writeFileSync(swPath, sw, 'utf-8');

console.log(`Bumped Secret Agent release to v${nextVersion} (${today}) across package.json, version.json, release.ts, and sw.js.`);
