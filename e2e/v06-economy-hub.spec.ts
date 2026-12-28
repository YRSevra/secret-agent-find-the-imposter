import { test, expect } from '@playwright/test';
import { attachErrorCollector } from './helpers';

test('v0.6.0 Competitive Hub: Profile, Shop buy/equip, Missions, Leaderboard & Season 1 at 360x800', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  try {
    const page = await ctx.newPage();
    const errs = attachErrorCollector(page);

    await page.goto('/hub');
    await expect(page.getByText(/Career Stats/i)).toBeVisible();
    await expect(page.getByText('120', { exact: true }).first()).toBeVisible(); // starter coins
    await expect(page.getByText(/SA-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/)).toBeVisible();

    const checkOverflow = async (label: string) => {
      const ov = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }));
      expect(ov.sw, `Overflow at ${label}`).toBeLessThanOrEqual(ov.cw + 1);
    };
    await checkOverflow('hub-profile');

    // Buy & equip Truth Seeker title in Shop (120 coins -> 0 coins)
    await page.getByRole('button', { name: /^Shop$/i }).click();
    await expect(page.getByRole('heading', { name: 'Truth Seeker' })).toBeVisible();
    await checkOverflow('hub-shop');

    const titleCard = page.locator('div', { hasText: 'Truth Seeker' }).filter({ has: page.getByRole('button', { name: /BUY · 120 COINS/i }) }).last();
    await titleCard.getByRole('button', { name: /BUY · 120 COINS/i }).click();
    await page.getByRole('button', { name: /^CONFIRM$/i }).click();
    await expect(page.getByText(/Unlocked Truth Seeker/i)).toBeVisible();

    // Missions tab
    await page.getByRole('button', { name: /^Missions$/i }).click();
    await expect(page.getByText(/Daily Missions/i)).toBeVisible();
    await expect(page.getByText(/Weekly Challenges/i)).toBeVisible();
    await checkOverflow('hub-missions');

    // Leaderboard tab
    await page.getByRole('button', { name: /^Ranks$/i }).click();
    await expect(page.getByRole('button', { name: /^global$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^friends$/i })).toBeVisible();
    await checkOverflow('hub-leaderboard');

    // Achievements tab
    await page.getByRole('button', { name: /^Badges$/i }).click();
    await expect(page.getByText('First Mission')).toBeVisible();
    await checkOverflow('hub-achievements');

    // Season 1 tab
    await page.getByRole('button', { name: /^Season 1$/i }).click();
    await expect(page.getByText(/Season 1: Ivory Cipher/i)).toBeVisible();
    await expect(page.getByText(/no payments or ads active/i)).toBeVisible();
    await checkOverflow('hub-season');

    expect(errs.pageErrors).toEqual([]);
    expect(errs.server5xx).toEqual([]);
  } finally {
    await ctx.close();
  }
});
