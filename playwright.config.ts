import { defineConfig } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

const E2E_PORT = 5179;
const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
export const E2E_STORE_FILE = path.resolve(process.cwd(), '.netlify/e2e-rooms.json');

/**
 * Resolve a local Chromium executable if cached in ms-playwright or system Chrome,
 * falling back to Playwright's default managed browser when available.
 */
function resolveExecutablePath(): string | undefined {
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

  const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(systemChrome)) return systemChrome;
  return undefined;
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: E2E_BASE_URL,
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    launchOptions: {
      executablePath: resolveExecutablePath(),
    },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
      },
    },
  ],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${E2E_PORT} --strictPort`,
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      LOCAL_STORE_FILE: E2E_STORE_FILE,
      ALLOWED_ORIGINS: `${E2E_BASE_URL},http://localhost:${E2E_PORT}`,
      NETLIFY: '',
      NETLIFY_SITE_ID: '',
      NETLIFY_BLOBS_TOKEN: '',
    },
  },
});
