import { test, expect, Page } from '@playwright/test';
import {
  attachErrorCollector,
  createRoomViaUI,
  deleteIsolatedRoom,
  getPageSession,
  getServerRoom,
  joinRoomViaUI,
  mutateIsolatedRoom,
} from './helpers';

const createdRooms: string[] = [];

test.afterEach(() => {
  for (const code of createdRooms.splice(0)) {
    deleteIsolatedRoom(code);
  }
});

async function assertNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth, `Horizontal overflow on ${label}`).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

const VIEWPORTS = [
  { name: 'desktop-1366', width: 1366, height: 768 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-430', width: 430, height: 932 },
];

for (const vp of VIEWPORTS) {
  test(`Responsive audit on ${vp.name} (${vp.width}x${vp.height}) across core, Duel, HowToPlay`, async ({ browser }) => {
    const ctxA = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const ctxB = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    try {
      const pageA = await ctxA.newPage();
      const pageB = await ctxB.newPage();
      const errA = attachErrorCollector(pageA);

      // Home & HowToPlay
      await pageA.goto('/');
      await assertNoHorizontalOverflow(pageA, `${vp.name} home`);
      await expect(pageA.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i })).toBeVisible();

      await pageA.goto('/how-to-play');
      await assertNoHorizontalOverflow(pageA, `${vp.name} how-to-play`);
      await expect(pageA.getByText(/\+1 PT/i).first()).toBeVisible();
      await expect(pageA.getByText(/Hail Mary/i)).toHaveCount(0);

      // Modal usable & fits viewport
      await pageA.goto('/');
      await pageA.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
      await assertNoHorizontalOverflow(pageA, `${vp.name} modal`);
      await expect(pageA.getByPlaceholder('e.g. SHADOW_RECON')).toBeVisible();
      await pageA.keyboard.press('Escape');

      // Lobby (long names check on narrow mobile!)
      const code = await createRoomViaUI(pageA, 'LONG_CODENAME_ALPHA', 'duel');
      createdRooms.push(code);
      await joinRoomViaUI(pageB, code, 'LONG_CODENAME_BETA');
      await assertNoHorizontalOverflow(pageA, `${vp.name} lobby`);

      // Role Reveal
      await pageA.getByRole('button', { name: /CONFIRM READY/i }).click();
      await pageB.getByRole('button', { name: /CONFIRM READY/i }).click();
      await pageA.getByRole('button', { name: /START MISSION/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
      await assertNoHorizontalOverflow(pageA, `${vp.name} role-reveal`);

      // Discussion
      await pageA.getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/discussion$`));
      await assertNoHorizontalOverflow(pageA, `${vp.name} discussion`);

      // Duel Guess
      mutateIsolatedRoom(code, (r) => {
        r.currentDiscussion!.status = 'COMPLETED';
        r.currentDiscussion!.currentPhase = 'COMPLETED';
      });
      await pageA.getByRole('button', { name: /COMMENCE DUEL WORD GUESS/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/duel-guess$`));
      await assertNoHorizontalOverflow(pageA, `${vp.name} duel-guess`);

      // Round Summary
      mutateIsolatedRoom(code, (r) => {
        r.currentDuelGuess!.endTime = new Date(Date.now() - 2000).toISOString();
      });
      await expect(pageA.getByRole('button', { name: /VIEW ROUND SUMMARY/i })).toBeVisible();
      await pageA.getByRole('button', { name: /VIEW ROUND SUMMARY/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/round-summary$`));
      await assertNoHorizontalOverflow(pageA, `${vp.name} round-summary`);

      expect(errA.pageErrors).toEqual([]);
      expect(errA.server5xx).toEqual([]);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
}

test('Mobile 360x800 overflow & usability check for Voting, FinalLeaderboard & RematchLobby', async ({ browser }) => {
  test.setTimeout(90_000);
  const vp = { width: 360, height: 800 };
  const contexts = await Promise.all([
    browser.newContext({ viewport: vp }),
    browser.newContext({ viewport: vp }),
    browser.newContext({ viewport: vp }),
  ]);
  try {
    const pages = await Promise.all(contexts.map((c) => c.newPage()));
    const err0 = attachErrorCollector(pages[0]);

    const targetNames = ['LONG_HOST_000001', 'LONG_AGENT_00002', 'LONG_AGENT_00003'];
    const code = await createRoomViaUI(pages[0], targetNames[0], 'classic');
    createdRooms.push(code);
    await joinRoomViaUI(pages[1], code, targetNames[1]);
    await joinRoomViaUI(pages[2], code, targetNames[2]);

    for (const p of pages) {
      await p.getByRole('button', { name: /CONFIRM READY/i }).click();
    }
    await pages[0].getByRole('button', { name: /START MISSION/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    }

    await pages[0].getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/discussion$`));
    }
    mutateIsolatedRoom(code, (r) => {
      r.currentDiscussion!.status = 'COMPLETED';
      r.currentDiscussion!.currentPhase = 'COMPLETED';
    });

    await pages[0].getByRole('button', { name: /COMMENCE CLASSIFIED VOTING/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/voting$`));
    }
    await assertNoHorizontalOverflow(pages[0], 'mobile-360 voting');

    // Complete Round 1 voting to verify tallied result overflow
    const sessions = await Promise.all(pages.map((p) => getPageSession(p)));
    const impId = getServerRoom(code)!.currentRound!.imposterPlayerId;
    const impIdx = sessions.findIndex((s) => s!.playerId === impId);
    const agentIdxs = [0, 1, 2].filter((i) => i !== impIdx);

    for (const idx of agentIdxs) {
      await pages[idx].locator('div.cursor-pointer', { hasText: targetNames[impIdx] }).first().click();
      await pages[idx].getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
      await pages[idx].getByRole('button', { name: /CONFIRM & SEAL/i }).click();
    }
    await pages[impIdx].locator('div.cursor-pointer', { hasText: targetNames[agentIdxs[0]] }).first().click();
    await pages[impIdx].getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await pages[impIdx].getByRole('button', { name: /CONFIRM & SEAL/i }).click();

    await expect(pages[0].getByText(/MISSION ACCOMPLISHED/i)).toBeVisible();
    await assertNoHorizontalOverflow(pages[0], 'mobile-360 voting-result');

    // Jump to MATCH_COMPLETED to inspect FinalLeaderboard & RematchLobby at 360x800
    mutateIsolatedRoom(code, (r) => {
      r.status = 'MATCH_COMPLETED';
      r.currentRound!.roundNumber = 3;
      r.currentMatch!.currentRoundNumber = 3;
      r.currentMatch!.status = 'MATCH_COMPLETED';
      r.currentMatch!.roundHistory = [
        {
          roundId: r.currentRound!.roundId,
          roundNumber: 1,
          imposterPlayerId: impId,
          secretWord: r.currentRound!.secretWord,
          category: r.currentRound!.selectedCategory,
          outcome: 'AGENTS_WIN',
          selectedPlayerId: impId,
          playerRoundPoints: Object.fromEntries(r.players.map((pl) => [pl.playerId, pl.playerId === impId ? 0 : 1])),
          votingResult: r.currentVoting!.result!,
          scoringApplied: true,
          completedAt: new Date().toISOString(),
        },
        {
          roundId: 'rnd_2_smoke',
          roundNumber: 2,
          imposterPlayerId: impId,
          secretWord: 'Submarine',
          category: 'Vehicles',
          outcome: 'AGENTS_WIN',
          selectedPlayerId: impId,
          playerRoundPoints: Object.fromEntries(r.players.map((pl) => [pl.playerId, pl.playerId === impId ? 0 : 1])),
          votingResult: r.currentVoting!.result!,
          scoringApplied: true,
          completedAt: new Date().toISOString(),
        },
        {
          roundId: 'rnd_3_smoke',
          roundNumber: 3,
          imposterPlayerId: impId,
          secretWord: 'Castle',
          category: 'Places',
          outcome: 'AGENTS_WIN',
          selectedPlayerId: impId,
          playerRoundPoints: Object.fromEntries(r.players.map((pl) => [pl.playerId, pl.playerId === impId ? 0 : 1])),
          votingResult: r.currentVoting!.result!,
          scoringApplied: true,
          completedAt: new Date().toISOString(),
        },
      ];
    });

    await pages[0].goto(`/room/${code}/final-results`);
    await expect(pages[0].getByText(/Mission Debrief & Final Standings/i)).toBeVisible();
    await assertNoHorizontalOverflow(pages[0], 'mobile-360 final-results');

    await pages[0].getByRole('button', { name: /PLAY AGAIN \(REQUEST REMATCH\)/i }).click();
    await pages[0].waitForURL(new RegExp(`/room/${code}/rematch$`));
    await assertNoHorizontalOverflow(pages[0], 'mobile-360 rematch-lobby');

    // Host cancels rematch -> clear notice appears on Final Leaderboard
    await pages[0].getByRole('button', { name: /CANCEL REMATCH/i }).click();
    await pages[0].waitForURL(new RegExp(`/room/${code}/final-results$`));
    await expect(pages[0].getByText(/previous rematch invitation was cancelled/i)).toBeVisible();

    expect(err0.pageErrors).toEqual([]);
    expect(err0.server5xx).toEqual([]);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
