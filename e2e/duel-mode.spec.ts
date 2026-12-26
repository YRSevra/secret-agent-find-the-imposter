import { test, expect, Page } from '@playwright/test';
import {
  apiPost,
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

async function startDuelToGuessPhase(pageA: Page, pageB: Page): Promise<{
  code: string;
  agentPage: Page;
  impPage: Page;
  secretWord: string;
  impPlayerId: string;
  impToken: string;
}> {
  const code = await createRoomViaUI(pageA, 'DUEL_HOST', 'duel');
  createdRooms.push(code);
  await joinRoomViaUI(pageB, code, 'DUEL_GUEST');

  await pageA.getByRole('button', { name: /CONFIRM READY/i }).click();
  await pageB.getByRole('button', { name: /CONFIRM READY/i }).click();
  await pageA.getByRole('button', { name: /START MISSION/i }).click();
  await pageA.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
  await pageB.waitForURL(new RegExp(`/room/${code}/role-reveal$`));

  const sessA = (await getPageSession(pageA))!;
  const sessB = (await getPageSession(pageB))!;
  const room = getServerRoom(code)!;
  const impId = room.currentRound!.imposterPlayerId;
  const secretWord = room.currentRound!.secretWord;

  const isAImp = sessA.playerId === impId;
  const impPage = isAImp ? pageA : pageB;
  const agentPage = isAImp ? pageB : pageA;
  const impSess = isAImp ? sessA : sessB;

  await expect(agentPage.getByText(secretWord, { exact: true })).toBeVisible();
  expect((await impPage.locator('body').innerText()).toLowerCase()).not.toContain(secretWord.toLowerCase());

  await pageA.getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
  await pageA.waitForURL(new RegExp(`/room/${code}/discussion$`));
  await pageB.waitForURL(new RegExp(`/room/${code}/discussion$`));

  mutateIsolatedRoom(code, (r) => {
    r.currentDiscussion!.endTime = new Date(Date.now() - 2000).toISOString();
  });

  await expect(pageA.getByRole('button', { name: /COMMENCE DUEL WORD GUESS/i })).toBeVisible();
  await pageA.getByRole('button', { name: /COMMENCE DUEL WORD GUESS/i }).click();
  await pageA.waitForURL(new RegExp(`/room/${code}/duel-guess$`));
  await pageB.waitForURL(new RegExp(`/room/${code}/duel-guess$`));

  return {
    code,
    agentPage,
    impPage,
    secretWord,
    impPlayerId: impSess.playerId,
    impToken: impSess.sessionToken,
  };
}

test('Duel Mode correct guess yields IMPOSTER_WIN (+2), hides word beforehand, blocks duplicate guess', async ({ browser, request }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const errA = attachErrorCollector(pageA);
    const errB = attachErrorCollector(pageB);

    const duel = await startDuelToGuessPhase(pageA, pageB);

    await expect(duel.agentPage.getByText(/AWAITING IMPOSTER GUESS/i)).toBeVisible();
    await expect(duel.impPage.getByText(/Crack the Secret Word/i)).toBeVisible();
    expect((await duel.impPage.locator('body').innerText()).toLowerCase()).not.toContain(duel.secretWord.toLowerCase());

    await duel.impPage.getByPlaceholder(/Enter your single guess/i).fill(`  ${duel.secretWord.toUpperCase()}  `);
    await duel.impPage.getByRole('button', { name: /LOCK IN FINAL GUESS/i }).click();
    await duel.impPage.getByRole('button', { name: /SUBMIT & SEAL/i }).click();

    await expect(duel.impPage.getByText(/IMPOSTER VICTORY \(\+2 PTS\)/i)).toBeVisible();
    await expect(duel.agentPage.getByText(/IMPOSTER VICTORY \(\+2 PTS\)/i)).toBeVisible();

    // Duplicate guess rejected via real API
    const dupRes = await apiPost(request, {
      action: 'SUBMIT_DUEL_GUESS',
      roomCode: duel.code,
      playerId: duel.impPlayerId,
      sessionToken: duel.impToken,
      guess: 'second attempt',
    });
    expect(dupRes.json.success).toBe(false);
    expect(dupRes.json.code).toBe('DUPLICATE_GUESS');

    // Proceed to Round Summary and verify +2 pts on server
    await duel.impPage.getByRole('button', { name: /VIEW ROUND SUMMARY/i }).click();
    await duel.impPage.waitForURL(new RegExp(`/room/${duel.code}/round-summary$`));
    await expect(duel.impPage.getByText(/2 PTS/i).first()).toBeVisible();
    expect(getServerRoom(duel.code)!.currentMatch!.cumulativeScores[duel.impPlayerId]).toBe(2);

    expect(errA.pageErrors).toEqual([]);
    expect(errB.pageErrors).toEqual([]);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('Duel Mode incorrect guess yields AGENTS_WIN (+1)', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const duel = await startDuelToGuessPhase(pageA, pageB);

    await duel.impPage.getByPlaceholder(/Enter your single guess/i).fill('totally-wrong-word');
    await duel.impPage.getByRole('button', { name: /LOCK IN FINAL GUESS/i }).click();
    await duel.impPage.getByRole('button', { name: /SUBMIT & SEAL/i }).click();

    await expect(duel.impPage.getByText(/AGENT VICTORY \(\+1 PT\)/i)).toBeVisible();
    await expect(duel.agentPage.getByText(/AGENT VICTORY \(\+1 PT\)/i)).toBeVisible();
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('Duel Mode timeout resolves automatically to AGENTS_WIN via real browser polling', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const duel = await startDuelToGuessPhase(pageA, pageB);

    mutateIsolatedRoom(duel.code, (r) => {
      r.currentDuelGuess!.endTime = new Date(Date.now() - 2000).toISOString();
    });

    await expect(duel.agentPage.getByText(/TIME EXPIRED/i)).toBeVisible();
    await expect(duel.impPage.getByText(/TIME EXPIRED/i)).toBeVisible();
    expect(getServerRoom(duel.code)!.currentDuelGuess!.outcome).toBe('AGENTS_WIN');
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test('Duel Mode full rematch flow across two real browsers', async ({ browser }) => {
  test.setTimeout(90_000);
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const code = await createRoomViaUI(pageA, 'RM_HOST', 'duel');
    createdRooms.push(code);
    await joinRoomViaUI(pageB, code, 'RM_GUEST');
    await pageA.getByRole('button', { name: /CONFIRM READY/i }).click();
    await pageB.getByRole('button', { name: /CONFIRM READY/i }).click();
    await pageA.getByRole('button', { name: /START MISSION/i }).click();
    await pageA.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    await pageB.waitForURL(new RegExp(`/room/${code}/role-reveal$`));

    for (let r = 1; r <= 3; r++) {
      await pageA.getByRole('button', { name: /OPEN INTERROGATION ARENA/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/discussion$`));
      mutateIsolatedRoom(code, (rm) => {
        rm.currentDiscussion!.status = 'COMPLETED';
        rm.currentDiscussion!.currentPhase = 'COMPLETED';
      });
      await pageA.getByRole('button', { name: /COMMENCE DUEL WORD GUESS/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/duel-guess$`));
      mutateIsolatedRoom(code, (rm) => {
        rm.currentDuelGuess!.endTime = new Date(Date.now() - 2000).toISOString();
      });
      await expect(pageA.getByRole('button', { name: /VIEW ROUND SUMMARY/i })).toBeVisible();
      await pageA.getByRole('button', { name: /VIEW ROUND SUMMARY/i }).click();
      await pageA.waitForURL(new RegExp(`/room/${code}/round-summary$`));
      if (r < 3) {
        await pageA.getByRole('button', { name: new RegExp(`COMMENCE ROUND ${r + 1}`, 'i') }).click();
        await pageA.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
      } else {
        await pageA.getByRole('button', { name: /VIEW FINAL LEADERBOARD/i }).click();
        await pageA.waitForURL(new RegExp(`/room/${code}/final-results$`));
        await pageB.goto(`/room/${code}/final-results`);
      }
    }

    await pageA.getByRole('button', { name: /PLAY AGAIN \(REQUEST REMATCH\)/i }).click();
    await pageA.waitForURL(new RegExp(`/room/${code}/rematch$`));

    // FinalLeaderboard keeps players on the dossier until they click the rematch CTA button
    // (preserving "VIEW FULL DOSSIER" navigation from RematchLobby without a bounce loop).
    await pageB.getByRole('button', { name: 'ENTER REMATCH LOBBY', exact: true }).click();
    await pageB.waitForURL(new RegExp(`/room/${code}/rematch$`));

    // Verify browser refresh recovery inside Rematch Lobby
    await pageB.reload();
    await expect(pageB.getByRole('heading', { name: /Classified Rematch Lobby/i })).toBeVisible();

    await pageB.getByRole('button', { name: /CONFIRM READY/i }).click();
    await expect(pageA.getByRole('button', { name: /COMMENCE REMATCH/i })).toBeEnabled();
    await pageA.getByRole('button', { name: /COMMENCE REMATCH/i }).click();
    await pageA.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    await pageB.waitForURL(new RegExp(`/room/${code}/role-reveal$`));
    expect(getServerRoom(code)!.currentMatch!.currentRoundNumber).toBe(1);
    expect(getServerRoom(code)!.matchHistoryArchive?.length).toBe(1);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
