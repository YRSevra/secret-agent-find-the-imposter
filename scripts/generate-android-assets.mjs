/**
 * Generates native Android launcher icons (standard, round, adaptive foreground)
 * and a Warm-Ivory branded splash screen from `public/logo.svg` using Playwright Chromium.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const RES_DIR = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const SVG_TEXT = fs.readFileSync(path.join(ROOT, 'public', 'logo.svg'), 'utf-8');
const SIZED_SVG = SVG_TEXT.replace(
  '<svg xmlns="http://www.w3.org/2000/svg"',
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"'
);

function resolveChromium() {
  const cacheDir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    for (const entry of fs.readdirSync(cacheDir).filter((n) => n.startsWith('chromium-')).sort().reverse()) {
      const macX64 = path.join(cacheDir, entry, 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
      if (fs.existsSync(macX64)) return macX64;
    }
  }
  const sys = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return fs.existsSync(sys) ? sys : undefined;
}

const DENSITIES = [
  { dir: 'mipmap-mdpi', icon: 48, fg: 108 },
  { dir: 'mipmap-hdpi', icon: 72, fg: 162 },
  { dir: 'mipmap-xhdpi', icon: 96, fg: 216 },
  { dir: 'mipmap-xxhdpi', icon: 144, fg: 324 },
  { dir: 'mipmap-xxxhdpi', icon: 192, fg: 432 },
];

async function shot(page, outPath, html, w, h, omitBg = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await page.screenshot({ path: outPath, type: 'png', omitBackground: omitBg });
}

async function main() {
  const browser = await chromium.launch({ executablePath: resolveChromium() });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  try {
    for (const d of DENSITIES) {
      const baseDir = path.join(RES_DIR, d.dir);
      await shot(
        page,
        path.join(baseDir, 'ic_launcher.png'),
        `<!doctype html><html><body style="margin:0;width:${d.icon}px;height:${d.icon}px;background:#0E6F56;display:flex;align-items:center;justify-content:center;"><div style="width:94%;height:94%;">${SIZED_SVG}</div></body></html>`,
        d.icon,
        d.icon
      );
      await shot(
        page,
        path.join(baseDir, 'ic_launcher_round.png'),
        `<!doctype html><html><body style="margin:0;width:${d.icon}px;height:${d.icon}px;background:transparent;display:flex;align-items:center;justify-content:center;"><div style="width:${d.icon}px;height:${d.icon}px;border-radius:50%;overflow:hidden;background:#0E6F56;display:flex;align-items:center;justify-content:center;"><div style="width:86%;height:86%;">${SIZED_SVG}</div></div></body></html>`,
        d.icon,
        d.icon,
        true
      );
      await shot(
        page,
        path.join(baseDir, 'ic_launcher_foreground.png'),
        `<!doctype html><html><body style="margin:0;width:${d.fg}px;height:${d.fg}px;background:transparent;display:flex;align-items:center;justify-content:center;"><div style="width:62%;height:62%;">${SIZED_SVG}</div></body></html>`,
        d.fg,
        d.fg,
        true
      );
    }

    // Clean branded Warm-Ivory splash screen
    await shot(
      page,
      path.join(RES_DIR, 'drawable', 'splash.png'),
      `<!doctype html><html><body style="margin:0;width:1080px;height:1920px;background:#FBF8F3;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:-apple-system,sans-serif;">
        <div style="width:240px;height:240px;margin-bottom:36px;">${SIZED_SVG}</div>
        <div style="font-size:64px;font-weight:900;color:#171C24;letter-spacing:-0.02em;">Secret <span style="color:#0E6F56;">Agent</span></div>
        <div style="font-size:24px;font-weight:700;color:#596170;letter-spacing:0.25em;margin-top:12px;">FIND THE IMPOSTER</div>
      </body></html>`,
      1080,
      1920
    );
    console.log('Generated all native Android launcher icons & branded splash screen.');
  } finally {
    await ctx.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
