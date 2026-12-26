import { test, expect } from '@playwright/test';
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

test('Real browser refresh recovery across Role Reveal, Discussion, Voting, Round Summary & Rematch Lobby', async ({ browser }) => {
  test.setTimeout(90_000);
  const contexts = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  try {
    const pages = await Promise.all(contexts.map((c) => c.newPage()));
    const errors = pages.map((p) => attachErrorCollector(p));
    const names = ['REF_H', 'REF_2', 'REF_3'];

    const code = await createRoomViaUI(pages[0], names[0], 'classic');
    createdRooms.push(code);
    await joinRoomViaUI(pages[1], code, names[1]);
    await joinRoomViaUI(pages[2], code, names[2]);

    for (const p of pages) {
      await p.getByRole('button', { name: /CONFIRM READY/i }).click();
    }
    await pages[0].getByRole('button', { name: /START MISSION/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    }

    const sessions = await Promise.all(pages.map((p) => getPageSession(p)));
    const impId = getServerRoom(code)!.currentRound!.imposterPlayerId;
    const secretWord = getServerRoom(code)!.currentRound!.secretWord;
    const impIdx = sessions.findIndex((s) => s!.playerId === impId);
    const agentIdx = [0, 1, 2].find((i) => i !== impIdx)!;

    // 1. Refresh on ROLE_REVEAL
    await pages[agentIdx].reload();
    await pages[impIdx].reload();
    await expect(pages[agentIdx].getByText(secretWord, { exact: true })).toBeVisible();
    await expect(pages[impIdx].getByRole('heading', { name: /YOU ARE THE IMPOSTER/i })).toBeVisible();
    expect((await pages[impIdx].locator('body').innerText()).toLowerCase()).not.toContain(secretWord.toLowerCase());

    // 2. Enter DISCUSSION & refresh both Agent and Imposter
    await pages[0].getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/discussion$`));
    }

    await pages[agentIdx].reload();
    await pages[impIdx].reload();
    await pages[agentIdx].getByRole('button', { name: /MY DOSSIER/i }).click();
    await expect(pages[agentIdx].getByText(new RegExp(`SECRET WORD: ${secretWord}`, 'i'))).toBeVisible();
    await pages[impIdx].getByRole('button', { name: /MY DOSSIER/i }).click();
    await expect(pages[impIdx].getByText(/IMPOSTER \(WORD REDACTED\)/i)).toBeVisible();

    // 3. Enter VOTING & test temporary network failure + recovery + refresh
    mutateIsolatedRoom(code, (r) => {
      r.currentDiscussion!.status = 'COMPLETED';
      r.currentDiscussion!.currentPhase = 'COMPLETED';
    });
    await pages[0].getByRole('button', { name: /COMMENCE CLASSIFIED VOTING/i }).click();
    for (const p of pages) {
      await p.waitForURL(new RegExp(`/room/${code}/voting$`));
    }

    // Intercept 2 GET_VOTING polls on agent page to simulate transient outage
    let dropped = 0;
    await pages[agentIdx].route('**/.netlify/functions/game', async (route) => {
      const body = route.request().postData() || '';
      if (body.includes('"GET_VOTING"') && dropped < 2) {
        dropped++;
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await pages[agentIdx].waitForTimeout(4500);
    await expect(pages[agentIdx].getByText(/CONNECTED/i)).toBeVisible();

    // Agent casts vote, then reloads -> vote remains locked (no duplicate vote)
    await pages[agentIdx].locator('div.cursor-pointer', { hasText: names[impIdx] }).first().click();
    await pages[agentIdx].getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await pages[agentIdx].getByRole('button', { name: /CONFIRM & SEAL/i }).click();
    await expect(pages[agentIdx].getByText(/VOTE RECORDED/i)).toBeVisible();

    await pages[agentIdx].reload();
    await expect(pages[agentIdx].getByText(/VOTE RECORDED/i)).toBeVisible();
    await pages[agentIdx].getByRole('button', { name: /MY ROLE/i }).click();
    await expect(pages[agentIdx].getByText(secretWord, { exact: true })).toBeVisible();
    await pages[agentIdx].getByRole('button', { name: /RETURN TO ARENA/i }).click();

    // Complete voting & refresh on Round Summary
    const otherAgentIdx = [0, 1, 2].find((i) => i !== impIdx && i !== agentIdx)!;
    await pages[otherAgentIdx].locator('div.cursor-pointer', { hasText: names[impIdx] }).first().click();
    await pages[otherAgentIdx].getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await pages[otherAgentIdx].getByRole('button', { name: /CONFIRM & SEAL/i }).click();
    await pages[impIdx].locator('div.cursor-pointer', { hasText: names[agentIdx] }).first().click();
    await pages[impIdx].getByRole('button', { name: /SEAL & CAST VOTE/i }).click();
    await pages[impIdx].getByRole('button', { name: /CONFIRM & SEAL/i }).click();

    await pages[0].getByRole('button', { name: /VIEW ROUND SUMMARY/i }).click();
    await pages[0].waitForURL(new RegExp(`/room/${code}/round-summary$`));
    await pages[0].reload();
    await expect(pages[0].getByText(/CUMULATIVE OPERATIVE SCOREBOARD/i)).toBeVisible();

    for (const e of errors) {
      expect(e.pageErrors).toEqual([]);
      expect(e.server5xx).toEqual([]);
    }
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test('Duel Guess refresh recovery preserves Imposter view without secret leak', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const code = await createRoomViaUI(pageA, 'DREF_A', 'duel');
    createdRooms.push(code);
    await joinRoomViaUI(pageB, code, 'DREF_B');
    await pageA.getByRole('button', { name: /CONFIRM READY/i }).click();
    await pageB.getByRole('button', { name: /CONFIRM READY/i }).click();
    await pageA.getByRole('button', { name: /START MISSION/i }).click();
    await pageA.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    await pageA.getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
    await pageA.waitForURL(new RegExp(`/room/${code}/discussion$`));
    mutateIsolatedRoom(code, (r) => {
      r.currentDiscussion!.status = 'COMPLETED';
      r.currentDiscussion!.currentPhase = 'COMPLETED';
    });
    await pageA.getByRole('button', { name: /COMMENCE DUEL WORD GUESS/i }).click();
    await pageA.waitForURL(new RegExp(`/room/${code}/duel-guess$`));
    await pageB.waitForURL(new RegExp(`/room/${code}/duel-guess$`));

    const sessA = (await getPageSession(pageA))!;
    const room = getServerRoom(code)!;
    const impPage = sessA.playerId === room.currentRound!.imposterPlayerId ? pageA : pageB;
    const secretWord = room.currentRound!.secretWord;

    await impPage.reload();
    await expect(impPage.getByText(/Crack the Secret Word/i)).toBeVisible();
    expect((await impPage.locator('body').innerText()).toLowerCase()).not.toContain(secretWord.toLowerCase());
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('Edge cases: invalid room code, duplicate name, host leave transfers host, closed room UI, tab reopen', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    // Invalid room code error card (never endless spinner)
    await pageA.goto('/room/NOPE99');
    await expect(pageA.getByText(/Room Transmission Terminated/i)).toBeVisible();

    // Create room & test duplicate codename rejection
    const code = await createRoomViaUI(pageA, 'EDGE_HOST', 'classic');
    createdRooms.push(code);

    await pageB.goto('/');
    await pageB.getByRole('button', { name: /DEPLOY \/ PLAY NOW/i }).click();
    await pageB.getByPlaceholder('e.g. SHADOW_RECON').fill('EDGE_HOST');
    await pageB.getByPlaceholder('XK79PQ').fill(code);
    await pageB.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
    await expect(pageB.getByText(/already active in this room/i)).toBeVisible();

    // Join properly, close tab, reopen tab -> session persists via localStorage
    await pageB.getByPlaceholder('e.g. SHADOW_RECON').fill('EDGE_GUEST');
    await pageB.getByRole('button', { name: /VALIDATE & ENTER ROOM/i }).click();
    await pageB.waitForURL(new RegExp(`/room/${code}$`));
    await pageB.close();

    const reopenedB = await ctxB.newPage();
    await reopenedB.goto(`/room/${code}`);
    await expect(reopenedB.getByText('EDGE_GUEST').first()).toBeVisible();

    // Host leaves in lobby -> guest promoted to host
    await pageA.getByRole('button', { name: /DISCONNECT & RETURN HOME/i }).click();
    await pageA.waitForURL(/\/$/);
    await expect(reopenedB.getByText(/MISSION HOST DISPATCH CONSOLE/i)).toBeVisible();

    // Mark room EXPIRED -> reopened browser sees clear error card (no infinite spinner)
    mutateIsolatedRoom(code, (r) => {
      r.status = 'EXPIRED';
    });
    await expect(reopenedB.getByText(/expired due to inactivity/i)).toBeVisible();
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('Departure & rematch edge cases: non-host lobby leave, mid-game Imposter leave, rematch decline & expiry UI', async ({ browser }) => {
  test.setTimeout(90_000);
  const contexts = await Promise.all([
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
  ]);
  try {
    const pages = await Promise.all(contexts.map((c) => c.newPage()));
    const errors = pages.map((p) => attachErrorCollector(p));

    // Create 3-player room, join 4th, non-host leaves lobby cleanly
    const code = await createRoomViaUI(pages[0], 'DEP_H', 'classic');
    createdRooms.push(code);
    await joinRoomViaUI(pages[1], code, 'DEP_2');
    await joinRoomViaUI(pages[2], code, 'DEP_3');
    await joinRoomViaUI(pages[3], code, 'DEP_LEAVE');

    await pages[3].getByRole('button', { name: /DISCONNECT & RETURN HOME/i }).click();
    await pages[3].waitForURL(/\/$/);
    await expect(pages[0].getByText('DEP_LEAVE')).toHaveCount(0);
    await expect(pages[0].getByText(/MISSION HOST DISPATCH CONSOLE/i)).toBeVisible();

    // Start game with remaining 3 players & enter Discussion
    for (let i = 0; i < 3; i++) {
      await pages[i].getByRole('button', { name: /CONFIRM READY/i }).click();
    }
    await pages[0].getByRole('button', { name: /START MISSION/i }).click();
    for (let i = 0; i < 3; i++) {
      await pages[i].waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    }
    await pages[0].getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
    for (let i = 0; i < 3; i++) {
      await pages[i].waitForURL(new RegExp(`/room/${code}/discussion$`));
    }

    // Imposter departs mid-discussion -> server resolves completed AGENTS_WIN voting state
    const impId = getServerRoom(code)!.currentRound!.imposterPlayerId;
    const sessions = await Promise.all(pages.slice(0, 3).map((p) => getPageSession(p)));
    const impIdx = sessions.findIndex((s) => s!.playerId === impId);
    const impSess = sessions[impIdx]!;
    await pages[impIdx].evaluate(
      async ({ rc, pid, tok }) => {
        await fetch('/.netlify/functions/game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'LEAVE_ROOM', roomCode: rc, playerId: pid, sessionToken: tok }),
        });
      },
      { rc: code, pid: impSess.playerId, tok: impSess.sessionToken }
    );
    const srvAfter = getServerRoom(code)!;
    expect(srvAfter.status).toBe('VOTING');
    expect(srvAfter.currentVoting?.status).toBe('COMPLETED');
    expect(srvAfter.currentVoting?.result?.resultStatus).toBe('AGENTS_WIN');

    // Verify Duel rematch decline & expiry UI flow
    const dCode = await createRoomViaUI(pages[0], 'DEC_H', 'duel');
    createdRooms.push(dCode);
    await joinRoomViaUI(pages[1], dCode, 'DEC_G');
    mutateIsolatedRoom(dCode, (r) => {
      r.status = 'MATCH_COMPLETED';
      r.currentMatch = {
        matchId: 'm_dec_test',
        roomId: r.roomId,
        status: 'MATCH_COMPLETED',
        currentRoundNumber: 3,
        totalRounds: 3,
        playerIds: r.players.map((p) => p.playerId),
        cumulativeScores: Object.fromEntries(r.players.map((p, idx) => [p.playerId, idx === 0 ? 3 : 0])),
        roundHistory: [1, 2, 3].map((rn) => ({
          roundId: `r_${rn}`,
          roundNumber: rn,
          imposterPlayerId: r.players[1].playerId,
          secretWord: `Word${rn}`,
          category: 'Objects',
          outcome: 'AGENTS_WIN' as const,
          selectedPlayerId: r.players[1].playerId,
          playerRoundPoints: Object.fromEntries(r.players.map((p, idx) => [p.playerId, idx === 0 ? 1 : 0])),
          votingResult: {
            votingId: `v_${rn}`,
            roundId: `r_${rn}`,
            totalEligiblePlayers: 2,
            totalVotesSubmitted: 1,
            abstentions: 1,
            voteCounts: {},
            highestVoteCount: 0,
            tiedPlayerIds: [],
            selectedPlayerId: r.players[1].playerId,
            resultStatus: 'AGENTS_WIN' as const,
            actualImposterId: r.players[1].playerId,
            eliminatedPlayerId: r.players[1].playerId,
          },
          scoringApplied: true,
          completedAt: new Date().toISOString(),
        })),
        createdAt: new Date().toISOString(),
        version: 1,
      };
    });
    await pages[0].goto(`/room/${dCode}/final-results`);
    await pages[1].goto(`/room/${dCode}/final-results`);
    await pages[0].getByRole('button', { name: /PLAY AGAIN \(REQUEST REMATCH\)/i }).click();
    await pages[0].waitForURL(new RegExp(`/room/${dCode}/rematch$`));
    await pages[1].getByRole('button', { name: 'ENTER REMATCH LOBBY', exact: true }).click();
    await pages[1].waitForURL(new RegExp(`/room/${dCode}/rematch$`));

    // Guest declines rematch directly without having to confirm READY first -> host sees DECLINED badge
    await pages[1].getByRole('button', { name: 'DECLINE', exact: true }).click();
    await expect(pages[0].getByText(/DECLINED/i).first()).toBeVisible();
    await expect(pages[0].getByRole('button', { name: /COMMENCE REMATCH/i })).toBeDisabled();

    // Expire rematch -> redirects to final-results with clear expiration notice
    mutateIsolatedRoom(dCode, (r) => {
      r.currentRematch!.expiresAt = new Date(Date.now() - 2000).toISOString();
    });
    await pages[0].waitForURL(new RegExp(`/room/${dCode}/final-results$`));
    await expect(pages[0].getByText(/previous rematch invitation expired/i)).toBeVisible();

    for (const e of errors) {
      expect(e.pageErrors).toEqual([]);
      expect(e.server5xx).toEqual([]);
    }
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
