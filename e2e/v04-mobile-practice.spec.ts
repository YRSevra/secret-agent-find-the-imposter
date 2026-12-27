import { test, expect } from '@playwright/test';
import {
  attachErrorCollector,
  createRoomViaUI,
  deleteIsolatedRoom,
} from './helpers';

const createdRooms: string[] = [];

test.afterEach(() => {
  for (const code of createdRooms.splice(0)) {
    deleteIsolatedRoom(code);
  }
});

test('PWA manifest & PNG icons serve cleanly with standalone display mode', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.orientation).toBe('portrait');
  const iconSizes = (manifest.icons || []).map((i: { sizes: string; type: string }) => `${i.sizes}:${i.type}`);
  expect(iconSizes).toContain('192x192:image/png');
  expect(iconSizes).toContain('512x512:image/png');

  for (const iconPath of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-512-maskable.png']) {
    const iconRes = await request.get(iconPath);
    expect(iconRes.status(), `Icon ${iconPath}`).toBe(200);
    expect(iconRes.headers()['content-type']).toContain('image/png');
  }
});

test('Dedicated mobile game shell hides desktop Navbar/Footer and provides contextual Hindi HELP sheet', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await ctx.newPage();
    const errs = attachErrorCollector(page);

    const code = await createRoomViaUI(page, 'MOBILE_SHELL', 'duel');
    createdRooms.push(code);

    // Compact GameTopBar visible with HELP button & room code
    await expect(page.getByRole('button', { name: /Open in-game Hindi help/i })).toBeVisible();
    await expect(page.getByText('LOBBY', { exact: true })).toBeVisible();

    // Desktop website Footer & full nav links hidden inside active rooms
    await expect(page.getByText(/ALL RIGHTS RESERVED/i)).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^INTEL$/i })).toHaveCount(0);

    // Contextual Hindi HELP bottom-sheet opens & expands Imposter example
    await page.getByRole('button', { name: /Open in-game Hindi help/i }).click();
    await expect(page.getByRole('dialog', { name: /In-Game Help/i })).toBeVisible();
    await expect(page.getByText(/LOBBY — KAISE SHURU KAREIN/i)).toBeVisible();
    await page.getByRole('button', { name: /Imposter kaise pakdein\? \(Example\)/i }).click();
    await expect(page.getByText(/PIZZA/i)).toBeVisible();
    await page.getByRole('button', { name: /SAMJH GAYA — GAME CONTINUE/i }).click();
    await expect(page.getByRole('dialog', { name: /In-Game Help/i })).toHaveCount(0);

    // Zero horizontal overflow
    const ov = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(ov.sw).toBeLessThanOrEqual(ov.cw + 1);
    expect(errs.pageErrors).toEqual([]);
    expect(errs.server5xx).toEqual([]);
  } finally {
    await ctx.close();
  }
});

test('Interactive Practice Round completes cleanly on mobile 360x800 with zero overflow', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  try {
    const page = await ctx.newPage();
    const errs = attachErrorCollector(page);

    await page.goto('/');
    await page.getByRole('link', { name: /TRY 60s PRACTICE ROUND/i }).click();
    await page.waitForURL(/\/practice$/);
    await expect(page.getByText(/PRACTICE TUTORIAL \/\/ DEMO ONLY/i)).toBeVisible();

    const checkOverflow = async (label: string) => {
      const ov = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }));
      expect(ov.sw, `Overflow at ${label}`).toBeLessThanOrEqual(ov.cw + 1);
    };

    await checkOverflow('step-0-intro');
    await page.getByRole('button', { name: /PRACTICE SHURU KAREIN/i }).click();

    // Step 1: Tap to reveal Agent role & Pizza word
    await page.getByRole('button', { name: /TAP KAREIN — ROLE DEKHEIN/i }).click();
    await expect(page.getByText('PIZZA', { exact: true })).toBeVisible();
    await checkOverflow('step-1-role');
    await page.getByRole('button', { name: /AB CLUES DEKHEIN/i }).click();

    // Step 2: Inspect clues (good / risky / suspicious)
    await page.getByRole('button', { name: /KABIR/i }).click();
    await expect(page.getByText(/SUSPICIOUS CLUE/i)).toBeVisible();
    await checkOverflow('step-2-clues');
    await page.getByRole('button', { name: /SAWAL PUCHHO/i }).click();

    // Step 3: Pick check-question
    await page.getByRole('button', { name: /Iska shape kaisa hota hai/i }).click();
    await expect(page.getByText(/Best sawal!/i)).toBeVisible();
    await checkOverflow('step-3-question');
    await page.getByRole('button', { name: /AB VOTE KAREIN/i }).click();

    // Step 4: Wrong vote gives retry feedback; Kabir vote succeeds!
    await page.getByRole('button', { name: /ROHAN/i }).click();
    await page.getByRole('button', { name: /SEAL PRACTICE VOTE/i }).click();
    await expect(page.getByText(/Oops! Woh to loyal Agent tha/i)).toBeVisible();

    await page.getByRole('button', { name: /KABIR/i }).click();
    await page.getByRole('button', { name: /SEAL PRACTICE VOTE/i }).click();
    await expect(page.getByText(/SAHI PAKDA!/i)).toBeVisible();
    await checkOverflow('step-4-vote');
    await page.getByRole('button', { name: /RESULT & SCORING DEKHEIN/i }).click();

    // Step 5: Final scoring summary
    await expect(page.getByText(/PLAY REAL MATCH NOW/i)).toBeVisible();
    await checkOverflow('step-5-result');

    expect(errs.pageErrors).toEqual([]);
    expect(errs.server5xx).toEqual([]);
  } finally {
    await ctx.close();
  }
});
