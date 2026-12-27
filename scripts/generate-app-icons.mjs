/**
 * Generates crisp raster PNG icons for Android Chrome WebAPK installation
 * from `public/logo.svg` using Playwright Chromium.
 * Outputs:
 *   - public/icons/icon-192.png
 *   - public/icons/icon-512.png
 *   - public/icons/icon-512-maskable.png
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const SVG_PATH = path.join(ROOT, 'public', 'logo.svg');
const OUT_DIR = path.join(ROOT, 'public', 'icons');

function resolveChromiumPath() {
  const cacheDir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const entry of entries) {
      const macX64 = path.join(
        cacheDir,
        entry,
        'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
      );
      const macArm = path.join(
        cacheDir,
        entry,
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
      );
      if (fs.existsSync(macX64)) return macX64;
      if (fs.existsSync(macArm)) return macArm;
    }
  }
  const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(sysChrome) ? sysChrome : undefined;
}

async function renderIcon(browser, svgText, size, innerPercent, outName) {
  const ctx = await browser.newContext({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const radius = outName.includes('maskable') ? '0%' : '22%';
  const bg = outName.includes('maskable') ? '#0E6F56' : '#FBF8F3';
  const sizedSvg = svgText.replace(
    '<svg xmlns="http://www.w3.org/2000/svg"',
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"'
  );
  await page.setContent(`<!doctype html>
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="margin:0;width:${size}px;height:${size}px;background:${bg};display:flex;align-items:center;justify-content:center;overflow:hidden;">
        <div style="width:${size}px;height:${size}px;border-radius:${radius};background:${bg};display:flex;align-items:center;justify-content:center;">
          <div style="width:${innerPercent}%;height:${innerPercent}%;display:flex;align-items:center;justify-content:center;">
            ${sizedSvg}
          </div>
        </div>
      </body>
    </html>`);
  const outPath = path.join(OUT_DIR, outName);
  await page.screenshot({ path: outPath, type: 'png' });
  await ctx.close();
  console.log(`Generated ${path.relative(ROOT, outPath)} (${size}x${size})`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const svgText = fs.readFileSync(SVG_PATH, 'utf-8');
  const browser = await chromium.launch({ executablePath: resolveChromiumPath() });
  try {
    await renderIcon(browser, svgText, 192, 74, 'icon-192.png');
    await renderIcon(browser, svgText, 512, 74, 'icon-512.png');
    await renderIcon(browser, svgText, 512, 60, 'icon-512-maskable.png');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
