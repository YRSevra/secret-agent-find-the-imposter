import { test, expect } from '@playwright/test';
import { attachErrorCollector } from './helpers';

test('v0.5.0 Warm-Ivory light theme default, dark mode toggle & persistence', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await ctx.newPage();
    const errs = attachErrorCollector(page);
    await page.goto('/');

    // Default theme is Warm Ivory (#FBF8F3 -> rgb(251, 248, 243))
    await expect.poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    ).toBe('rgb(251, 248, 243)');

    // Welcome banner visible on first visit & dismissible
    await expect(page.getByText(/First time here\?/i)).toBeVisible();
    await page.getByRole('button', { name: /Dismiss welcome banner/i }).click();
    await expect(page.getByText(/First time here\?/i)).toHaveCount(0);

    // Toggle to dark mode and confirm persistence after reload
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect.poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    ).toBe('rgb(13, 17, 23)');
    await page.reload();
    await expect.poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    ).toBe('rgb(13, 17, 23)');

    expect(errs.pageErrors).toEqual([]);
    expect(errs.server5xx).toEqual([]);
  } finally {
    await ctx.close();
  }
});

test('v0.5.0 version.json, sw.js, thumbnail & WebVTT captions serve cleanly', async ({ request }) => {
  const verRes = await request.get('/version.json');
  expect(verRes.status()).toBe(200);
  const ver = await verRes.json();
  expect(ver.latestVersion).toBe('0.6.0');
  expect(ver.androidApk.available).toBe(true);
  expect(ver.androidApk.url).toMatch(/^https:\/\/github\.com\/YRSevra\/secret-agent-find-the-imposter\/releases\/download\/v0\.5\.1\//);
  expect(ver.androidApk.sha256).toMatch(/^[a-f0-9]{64}$/);

  const swRes = await request.get('/sw.js');
  expect(swRes.status()).toBe(200);
  expect(await swRes.text()).toContain('SKIP_WAITING');

  const thumbRes = await request.get('/tutorial/masterclass-thumbnail.jpg');
  expect(thumbRes.status()).toBe(200);

  const vttRes = await request.get('/videos/subtitles-hi.vtt');
  expect(vttRes.status()).toBe(200);
  expect(await vttRes.text()).toContain('WEBVTT');
});

test('v0.5.0 in-game Hindi Masterclass video player works cleanly at 360x800', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  try {
    const page = await ctx.newPage();
    const errs = attachErrorCollector(page);
    await page.goto('/');

    await page.getByRole('button', { name: /WATCH HINDI TUTORIAL/i }).click();
    const dialog = page.getByRole('dialog', { name: /Hindi Gameplay Masterclass Video Player/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Create Room/i })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Good Clues/i })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Find Imposter/i })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Voting/i })).toBeVisible();

    // Playback speed cycles cleanly
    const speedBtn = dialog.getByRole('button', { name: /Playback speed/i });
    await speedBtn.click();
    await expect(speedBtn).toHaveText('1.25×');

    const ov = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(ov.sw).toBeLessThanOrEqual(ov.cw + 1);

    await dialog.getByRole('button', { name: /Close video player/i }).click();
    await expect(dialog).toHaveCount(0);
    expect(errs.pageErrors).toEqual([]);
  } finally {
    await ctx.close();
  }
});
