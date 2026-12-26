import { test, expect, BrowserContext, Page } from '@playwright/test';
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

async function readyAllAndStartClassic(pages: Page[]): Promise<void> {
  for (const p of pages) {
    await p.getByRole('button', { name: /CONFIRM READY/i }).click();
    await expect(p.getByRole('button', { name: /SET NOT READY/i })).toBeVisible();
  }
  const startBtn = pages[0].getByRole('button', { name: /START MISSION/i });
  await expect(startBtn).toBeEnabled();
  await startBtn.click();
  for (const p of pages) {
    await p.waitForURL(/\/room\/[A-Z0-9]{6}\/role-reveal$/);
  }
}

async function completeVoteForPlayer(page: Page, targetName: string): Promise<void> {
  // Click the suspect card containing the target display name
  await page.locator('div.cursor-pointer', { hasText: targetName }).first().click();
  await page.getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
  await page.getByRole('button', { name: /CONFIRM & SEAL/i }).click();
  // Last voter can transition directly to DEADLOCK/COMPLETED without lingering on VOTE RECORDED
  await expect(
    page.getByText(/VOTE RECORDED|DEADLOCK ENCOUNTERED|MISSION ACCOMPLISHED|IMPOSTER VICTORY/i).first()
  ).toBeVisible();
}

test('Classic Mode enforces 3-player minimum when only 2 players join', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const errA = attachErrorCollector(pageA);
    const errB = attachErrorCollector(pageB);

    const code = await createRoomViaUI(pageA, 'ALPHA_ONE', 'classic');
    createdRooms.push(code);
    await joinRoomViaUI(pageB, code, 'BETA_TWO');

    await expect(pageA.getByText('BETA_TWO')).toBeVisible();
    await expect(pageB.getByText('ALPHA_ONE')).toBeVisible();

    await pageA.getByRole('button', { name: /CONFIRM READY/i }).click();
    await pageB.getByRole('button', { name: /CONFIRM READY/i }).click();

    await expect(pageA.getByText(/Need 1 more operative/i)).toBeVisible();
    await expect(pageA.getByRole('button', { name: /START MISSION/i })).toBeDisabled();

    expect(errA.pageErrors).toEqual([]);
    expect(errB.pageErrors).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('Classic Mode full 3-player 3-round match across 3 browsers (Q&A, chat, tie->revote, scoring, leaderboard)', async ({ browser }) => {
  test.setTimeout(120_000);
  const contexts: BrowserContext[] = [];
  try {
    for (let i = 0; i < 3; i++) {
      contexts.push(await browser.newContext());
    }
    const pages = await Promise.all(contexts.map((c) => c.newPage()));
    const errors = pages.map((p) => attachErrorCollector(p));
    const names = ['HOST_ACE', 'AGENT_TWO', 'AGENT_THREE'];

    const code = await createRoomViaUI(pages[0], names[0], 'classic');
    createdRooms.push(code);
    await joinRoomViaUI(pages[1], code, names[1]);
    await joinRoomViaUI(pages[2], code, names[2]);

    for (const p of pages) {
      for (const n of names) {
        await expect(p.getByText(n).first()).toBeVisible();
      }
    }

    await readyAllAndStartClassic(pages);

    const sessions = await Promise.all(pages.map((p) => getPageSession(p)));

    for (let roundNum = 1; roundNum <= 3; roundNum++) {
      const serverRoom = getServerRoom(code)!;
      const imposterId = serverRoom.currentRound!.imposterPlayerId;
      const secretWord = serverRoom.currentRound!.secretWord;
      const roles = Object.values(serverRoom.currentRound!.playerRoles);
      expect(roles.filter((r) => r === 'IMPOSTER')).toHaveLength(1);
      expect(roles.filter((r) => r === 'AGENT')).toHaveLength(2);

      // Verify UI matches private role assignment & zero secret word leak to Imposter
      for (let i = 0; i < 3; i++) {
        const isImp = sessions[i]!.playerId === imposterId;
        if (isImp) {
          await expect(pages[i].getByRole('heading', { name: /YOU ARE THE IMPOSTER/i })).toBeVisible();
          const bodyText = await pages[i].locator('body').innerText();
          expect(bodyText.toLowerCase()).not.toContain(secretWord.toLowerCase());
        } else {
          await expect(pages[i].getByText(/YOU ARE A SECRET AGENT/i)).toBeVisible();
          await expect(pages[i].getByText(secretWord, { exact: true })).toBeVisible();
        }
      }

      // Host opens discussion
      await pages[0].getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
      for (const p of pages) {
        await p.waitForURL(new RegExp(`/room/${code}/discussion$`));
      }

      if (roundNum === 1) {
        // Real Q&A turn + live radio chat message
        const targetOptionValue = await pages[0]
          .locator('select option')
          .evaluateAll((opts) => {
            const match = opts.find((o) => o.textContent?.toUpperCase().includes('AGENT_TWO'));
            return match ? (match as HTMLOptionElement).value : '';
          });
        expect(targetOptionValue).not.toBe('');
        await pages[0].locator('select').selectOption(targetOptionValue);
        await pages[0].locator('textarea').fill('Is it usually indoors?');
        await pages[0].getByRole('button', { name: /SUBMIT OFFICIAL INTERROGATION QUESTION/i }).click();

        await expect(pages[1].getByText(/Is it usually indoors\?/i).first()).toBeVisible();
        await pages[1].locator('textarea').fill('Depends on the weather.');
        await pages[1].getByRole('button', { name: /TRANSMIT OFFICIAL ANSWER/i }).click();

        // Live chat from player 2 seen by player 0
        await pages[2].getByPlaceholder(/Broadcast message/i).fill('Watching answers closely.');
        await pages[2].locator('form button[type="submit"]').last().click();
        await expect(pages[0].getByText(/Watching answers closely\./i).first()).toBeVisible();

        // Test synchronized discussion expiry via server endTime + real getDiscussion polling
        mutateIsolatedRoom(code, (r) => {
          r.currentDiscussion!.endTime = new Date(Date.now() - 2000).toISOString();
        });
        for (const p of pages) {
          await expect(p.getByText(/Interrogation Session Finalized/i)).toBeVisible();
        }
      } else {
        // Fast-forward discussion expiry for rounds 2 & 3
        mutateIsolatedRoom(code, (r) => {
          r.currentDiscussion!.endTime = new Date(Date.now() - 2000).toISOString();
        });
        await expect(pages[0].getByRole('button', { name: /COMMENCE CLASSIFIED VOTING/i })).toBeVisible();
      }

      // Host commences voting
      await pages[0].getByRole('button', { name: /COMMENCE CLASSIFIED VOTING/i }).click();
      for (const p of pages) {
        await p.waitForURL(new RegExp(`/room/${code}/voting$`));
      }

      const impIdx = sessions.findIndex((s) => s!.playerId === imposterId);
      const agentIndices = [0, 1, 2].filter((idx) => idx !== impIdx);

      if (roundNum === 2) {
        // Round 2: trigger 3-way tie -> TIE_DISCUSSION -> expire -> REVOTE -> Agents win
        await completeVoteForPlayer(pages[0], names[1]);
        await completeVoteForPlayer(pages[1], names[2]);
        await completeVoteForPlayer(pages[2], names[0]);

        for (const p of pages) {
          await expect(p.getByText(/DEADLOCK ENCOUNTERED/i)).toBeVisible();
        }

        // Expire tie discussion -> real getVoting polling transitions all browsers to REVOTE
        mutateIsolatedRoom(code, (r) => {
          r.currentVoting!.endTime = new Date(Date.now() - 2000).toISOString();
        });
        for (const p of pages) {
          await expect(p.getByText(/REVOTE BALLOT/i)).toBeVisible();
        }

        // Agents catch the Imposter in the revote
        await completeVoteForPlayer(pages[agentIndices[0]], names[impIdx]);
        await completeVoteForPlayer(pages[agentIndices[1]], names[impIdx]);
        await completeVoteForPlayer(pages[impIdx], names[agentIndices[0]]);
      } else {
        // Rounds 1 & 3: Agents vote Imposter out
        await completeVoteForPlayer(pages[agentIndices[0]], names[impIdx]);
        await completeVoteForPlayer(pages[agentIndices[1]], names[impIdx]);
        await completeVoteForPlayer(pages[impIdx], names[agentIndices[0]]);
      }

      for (const p of pages) {
        await expect(p.getByText(/MISSION ACCOMPLISHED \/\/ AGENTS WIN/i)).toBeVisible();
      }

      // Proceed to Round Summary
      await pages[0].getByRole('button', { name: /VIEW ROUND SUMMARY/i }).click();
      await pages[0].waitForURL(new RegExp(`/room/${code}/round-summary$`));
      for (const p of pages.slice(1)) {
        await p.waitForURL(new RegExp(`/room/${code}/round-summary$`));
      }

      if (roundNum < 3) {
        await pages[0].getByRole('button', { name: new RegExp(`COMMENCE ROUND ${roundNum + 1}`, 'i') }).click();
        for (const p of pages) {
          await p.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
        }
      } else {
        await pages[0].getByRole('button', { name: /VIEW FINAL LEADERBOARD/i }).click();
        await pages[0].waitForURL(new RegExp(`/room/${code}/final-results$`));
        await expect(pages[0].getByText(/Mission Debrief & Final Standings/i)).toBeVisible();
        for (const n of names) {
          await expect(pages[0].getByText(n).first()).toBeVisible();
        }
      }
    }

    // Verify zero uncaught page errors or 5xx responses across all 3 browsers
    for (const e of errors) {
      expect(e.pageErrors).toEqual([]);
      expect(e.server5xx).toEqual([]);
    }
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test('Classic Mode voting expires automatically via real browser getVoting polling', async ({ browser }) => {
  const contexts = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  try {
    const pages = await Promise.all(contexts.map((c) => c.newPage()));
    const names = ['VEXP_A', 'VEXP_B', 'VEXP_C'];
    const code = await createRoomViaUI(pages[0], names[0], 'classic');
    createdRooms.push(code);
    await joinRoomViaUI(pages[1], code, names[1]);
    await joinRoomViaUI(pages[2], code, names[2]);
    await readyAllAndStartClassic(pages);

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

    // Only 1 agent casts a vote targeting the Imposter; 2 players abstain
    const sessions = await Promise.all(pages.map((p) => getPageSession(p)));
    const impId = getServerRoom(code)!.currentRound!.imposterPlayerId;
    const impIdx = sessions.findIndex((s) => s!.playerId === impId);
    const voterIdx = [0, 1, 2].find((i) => i !== impIdx)!;
    await completeVoteForPlayer(pages[voterIdx], names[impIdx]);

    // Expire voting deadline -> real browser polling closes voting automatically
    mutateIsolatedRoom(code, (r) => {
      r.currentVoting!.endTime = new Date(Date.now() - 2000).toISOString();
    });

    for (const p of pages) {
      await expect(p.getByText(/MISSION ACCOMPLISHED \/\/ AGENTS WIN/i)).toBeVisible();
    }
    expect(getServerRoom(code)!.currentVoting!.status).toBe('COMPLETED');
    expect(getServerRoom(code)!.currentVoting!.result!.abstentions).toBe(2);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
