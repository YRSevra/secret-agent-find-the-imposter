import fs from 'node:fs';
import path from 'node:path';
import { APP_VERSION, compareSemver, isSafeReleaseUrl } from '../config/release';

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string): void {
  if (condition) {
    console.log(`✅ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${msg}`);
    failed++;
  }
}

console.log('\n================================================================');
console.log(' V0.5.0 RELEASE, UPDATE SYSTEM & SECURITY VERIFICATION SUITE    ');
console.log('================================================================\n');

// Semver comparisons
assert(compareSemver('0.4.0', '0.5.0') === -1, 'compareSemver: 0.4.0 < 0.5.0');
assert(compareSemver('0.5.0', '0.5.0') === 0, 'compareSemver: 0.5.0 === 0.5.0');
assert(compareSemver('v1.0.0', '0.9.9') === 1, 'compareSemver: v1.0.0 > 0.9.9');
assert(compareSemver('0.5.10', '0.5.2') === 1, 'compareSemver: 0.5.10 > 0.5.2');

// Safe download / update URL validation
assert(isSafeReleaseUrl('https://secret-agent-find-the-imposter.netlify.app/'), 'isSafeReleaseUrl accepts HTTPS');
assert(isSafeReleaseUrl('./videos/secret-agent-hindi-masterclass.mp4'), 'isSafeReleaseUrl accepts relative ./');
assert(!isSafeReleaseUrl('http://insecure.example.com/app.apk'), 'isSafeReleaseUrl rejects plain HTTP');
assert(!isSafeReleaseUrl('javascript:alert(1)'), 'isSafeReleaseUrl rejects javascript: URI');
assert(!isSafeReleaseUrl('//evil.example.com/app.apk'), 'isSafeReleaseUrl rejects protocol-relative //');
assert(!isSafeReleaseUrl(null), 'isSafeReleaseUrl rejects null');

// Central version.json matches release.ts & package.json
const versionJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/version.json'), 'utf-8'));
const pkgJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'));
assert(versionJson.currentVersion === APP_VERSION, 'version.json currentVersion matches APP_VERSION');
assert(versionJson.latestVersion === APP_VERSION, 'version.json latestVersion matches APP_VERSION');
assert(pkgJson.version === APP_VERSION, 'package.json version matches APP_VERSION');
assert(Array.isArray(versionJson.releaseNotes) && versionJson.releaseNotes.length >= 2, 'version.json has releaseNotes');
assert(
  versionJson.androidApk.available === false || isSafeReleaseUrl(versionJson.androidApk.url),
  'androidApk never advertises an unsafe or missing URL'
);

// Service worker safety rules
const swSource = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf-8');
assert(swSource.includes('/.netlify/functions/'), 'sw.js bypasses cache for Netlify Functions API');
assert(swSource.includes('/version.json'), 'sw.js bypasses cache for live version.json');
assert(swSource.includes('SKIP_WAITING'), 'sw.js supports controlled activation via SKIP_WAITING');
assert(swSource.includes(`secret-agent-v${APP_VERSION}`), 'sw.js CACHE_VERSION matches APP_VERSION');

// Chapter list integrity
const chapters = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/config/videoChapters.json'), 'utf-8'));
assert(Array.isArray(chapters) && chapters.length >= 7, 'videoChapters.json has >= 7 chapters');
let monotonic = true;
for (let i = 1; i < chapters.length; i++) {
  if (chapters[i].start < chapters[i - 1].start) monotonic = false;
}
assert(monotonic, 'videoChapters.json timestamps are monotonically non-decreasing');

console.log('\n================================================================');
console.log(` V0.5.0 RELEASE SUITE SUMMARY: ${passed}/${passed + failed} TESTS PASSED`);
console.log('================================================================\n');
if (failed > 0) process.exit(1);
