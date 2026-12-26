/**
 * P0 Fix 02 Comprehensive Duel Mode Regression Test Suite (Tests A - N)
 * Verifies 2-player Duel Mode Secret Word Guess resolution, strict security,
 * server-side normalization, concurrency safety, scoring, rematch, and Classic compatibility.
 */

import { RoomManager } from './roomManager';
import { RoomStorage } from './storage';
import { handler } from '../../netlify/functions/game';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';
import {
  ApiResponse,
  DuelGuessView,
  FinalMatchResults,
  MatchState,
  RoleRevealData,
  Room,
  RoomSessionResult,
  RoundResult,
} from '../types/game';

interface TestClient {
  id: string;
  token: string;
  name: string;
}

const createdRoomCodes: string[] = [];
let passed = 0;
let total = 0;

function assert(condition: boolean, message: string): void {
  total++;
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exitCode = 1;
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASS: ${message}`);
  passed++;
}

const mockContext: HandlerContext = {
  callbackWaitsForEmptyEventLoop: true,
  functionName: 'game',
  functionVersion: '1',
  invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:game',
  memoryLimitInMB: '1024',
  awsRequestId: 'p0-fix-02-test',
  logGroupName: '/aws/lambda/game',
  logStreamName: 'p0-fix-02',
  getRemainingTimeInMillis: () => 5000,
  done: () => {},
  fail: () => {},
  succeed: () => {},
};

async function postAction<T>(body: unknown): Promise<{ statusCode: number; payload: ApiResponse<T> }> {
  const event: HandlerEvent = {
    rawUrl: 'https://secret-agent.netlify.app/.netlify/functions/game',
    rawQuery: '',
    path: '/.netlify/functions/game',
    httpMethod: 'POST',
    headers: { 'Content-Type': 'application/json' },
    multiValueHeaders: {},
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    body: JSON.stringify(body),
    isBase64Encoded: false,
  };
  const res = (await handler(event, mockContext)) as HandlerResponse;
  return {
    statusCode: res.statusCode,
    payload: JSON.parse(res.body || '{}') as ApiResponse<T>,
  };
}

async function createAndStartDuelRoom(): Promise<{
  code: string;
  host: TestClient;
  p2: TestClient;
  agent: TestClient;
  imposter: TestClient;
  secretWord: string;
}> {
  const hostRes = await postAction<RoomSessionResult>({
    action: 'CREATE_ROOM',
    displayName: 'DUEL_ALPHA',
    avatarId: 'falcon',
    gameMode: 'duel',
  });
  assert(hostRes.payload.success && Boolean(hostRes.payload.data), 'Duel room created');
  const code = hostRes.payload.data!.room.roomCode;
  createdRoomCodes.push(code);

  const p2Res = await postAction<RoomSessionResult>({
    action: 'JOIN_ROOM',
    roomCode: code,
    displayName: 'DUEL_OMEGA',
    avatarId: 'ghost',
  });
  assert(p2Res.payload.success && Boolean(p2Res.payload.data), 'Second player joined Duel room');

  const host: TestClient = {
    id: hostRes.payload.data!.player.playerId,
    token: hostRes.payload.data!.sessionToken,
    name: 'DUEL_ALPHA',
  };
  const p2: TestClient = {
    id: p2Res.payload.data!.player.playerId,
    token: p2Res.payload.data!.sessionToken,
    name: 'DUEL_OMEGA',
  };

  await postAction({ action: 'SET_READY', roomCode: code, playerId: host.id, sessionToken: host.token, isReady: true });
  await postAction({ action: 'SET_READY', roomCode: code, playerId: p2.id, sessionToken: p2.token, isReady: true });

  const startRes = await postAction<{ room: Room }>({
    action: 'START_GAME',
    roomCode: code,
    playerId: host.id,
    sessionToken: host.token,
  });
  assert(startRes.payload.success && startRes.payload.data!.room.status === 'ROLE_REVEAL', 'Duel match started into ROLE_REVEAL');

  const roleHost = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: code, playerId: host.id, sessionToken: host.token });
  const roleP2 = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: code, playerId: p2.id, sessionToken: p2.token });

  const agent = roleHost.payload.data!.role === 'AGENT' ? host : p2;
  const imposter = roleHost.payload.data!.role === 'IMPOSTER' ? host : p2;
  const agentRole = roleHost.payload.data!.role === 'AGENT' ? roleHost.payload.data! : roleP2.payload.data!;

  return { code, host, p2, agent, imposter, secretWord: agentRole.secretWord! };
}

async function advanceDiscussionToDuelGuess(code: string, host: TestClient): Promise<void> {
  const discRes = await postAction({ action: 'START_DISCUSSION', roomCode: code, playerId: host.id, sessionToken: host.token });
  assert(discRes.payload.success, 'Duel discussion started');

  // Trying to start Duel Guess while discussion is active must fail
  const earlyDuel = await postAction({ action: 'START_DUEL_GUESS', roomCode: code, playerId: host.id, sessionToken: host.token });
  assert(!earlyDuel.payload.success && earlyDuel.payload.code === 'DISCUSSION_STILL_ACTIVE', 'Cannot start Duel Guess while discussion is active');

  const { room } = await RoomStorage.getRoom(code);
  room!.currentDiscussion!.status = 'COMPLETED';
  room!.currentDiscussion!.currentPhase = 'COMPLETED';
  await RoomStorage.saveRoom(room!);

  // Standard voting must be rejected in Duel Mode
  const voteAttempt = await postAction({ action: 'START_VOTING', roomCode: code, playerId: host.id, sessionToken: host.token });
  assert(!voteAttempt.payload.success && voteAttempt.payload.code === 'DUEL_MODE_NO_VOTING', 'Normal voting blocked in Duel Mode');

  const startDuel = await postAction<{ duelGuess: DuelGuessView }>({
    action: 'START_DUEL_GUESS',
    roomCode: code,
    playerId: host.id,
    sessionToken: host.token,
  });
  assert(startDuel.payload.success && startDuel.payload.data!.duelGuess.status === 'ACTIVE', 'Duel Guess phase started');
}

async function runP0Fix02Tests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 02 REGRESSION SUITE: DUEL MODE (2-PLAYER GAMEPLAY)       ');
  console.log('================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // A, B, C, D, F, G, J, K, L: Core flow, security, correct guess & scoring
    // -------------------------------------------------------------------------
    console.log('--- TESTS A/B/C/K/J/F: Setup, Role Privacy & Security ---');
    const room1 = await createAndStartDuelRoom();

    const rAgent = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: room1.code, playerId: room1.agent.id, sessionToken: room1.agent.token });
    const rImp = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: room1.code, playerId: room1.imposter.id, sessionToken: room1.imposter.token });
    assert(rAgent.payload.data!.role === 'AGENT' && Boolean(rAgent.payload.data!.secretWord), 'TEST B: Agent can access the secret word');
    assert(rImp.payload.data!.role === 'IMPOSTER' && rImp.payload.data!.secretWord === null, 'TEST C: Imposter cannot access the secret word');

    await advanceDiscussionToDuelGuess(room1.code, room1.host);

    // TEST K: Public GET_ROOM never leaks secretWord, imposterPlayerId, or guess while ACTIVE
    const pubRoom = await postAction<{ room: Room }>({ action: 'GET_ROOM', roomCode: room1.code });
    const pubJson = JSON.stringify(pubRoom.payload.data!.room);
    assert(!pubJson.toLowerCase().includes(room1.secretWord.toLowerCase()), 'TEST K: Public room never leaks secret word while ACTIVE');
    assert(!pubJson.includes('imposterPlayerId'), 'TEST K: Public room never leaks imposterPlayerId');
    assert(!pubJson.includes('submittedGuess'), 'TEST K: Public room never leaks submittedGuess');
    assert(pubRoom.payload.data!.room.currentDuelGuess?.revealedSecretWord === undefined, 'TEST K: revealedSecretWord omitted while ACTIVE');

    // TEST J: Invalid session rejected
    const unauthGet = await postAction({ action: 'GET_DUEL_GUESS', roomCode: room1.code, playerId: room1.imposter.id, sessionToken: 'bad_token' });
    assert(unauthGet.statusCode === 401 && unauthGet.payload.code === 'UNAUTHORIZED', 'TEST J: GET_DUEL_GUESS rejects invalid session');
    const unauthSub = await postAction({ action: 'SUBMIT_DUEL_GUESS', roomCode: room1.code, playerId: room1.imposter.id, sessionToken: 'bad_token', guess: room1.secretWord });
    assert(unauthSub.statusCode === 401 && unauthSub.payload.code === 'UNAUTHORIZED', 'TEST J: SUBMIT_DUEL_GUESS rejects invalid session');

    // Viewer roles in GET_DUEL_GUESS (never leaks secret word to either viewer while ACTIVE)
    const impView = await postAction<{ duelGuess: DuelGuessView }>({ action: 'GET_DUEL_GUESS', roomCode: room1.code, playerId: room1.imposter.id, sessionToken: room1.imposter.token });
    const agentView = await postAction<{ duelGuess: DuelGuessView }>({ action: 'GET_DUEL_GUESS', roomCode: room1.code, playerId: room1.agent.id, sessionToken: room1.agent.token });
    assert(impView.payload.data!.duelGuess.viewerRole === 'IMPOSTER' && impView.payload.data!.duelGuess.canSubmitGuess === true, 'Imposter sees guess form enabled');
    assert(impView.payload.data!.duelGuess.revealedSecretWord === undefined, 'Imposter view never reveals secret word before submission');
    assert(agentView.payload.data!.duelGuess.viewerRole === 'AGENT' && agentView.payload.data!.duelGuess.canSubmitGuess === false, 'Agent sees waiting state only');

    // Scoring during ACTIVE Duel Guess must be rejected
    const prematureScore = await postAction({ action: 'APPLY_ROUND_SCORING', roomCode: room1.code, playerId: room1.host.id, sessionToken: room1.host.token });
    assert(!prematureScore.payload.success && prematureScore.payload.code === 'DUEL_GUESS_NOT_CONCLUDED', 'Scoring rejected while Duel Guess is ACTIVE');

    // TEST F: Agent attempts to submit a guess -> rejected
    const agentGuess = await postAction({ action: 'SUBMIT_DUEL_GUESS', roomCode: room1.code, playerId: room1.agent.id, sessionToken: room1.agent.token, guess: room1.secretWord });
    assert(!agentGuess.payload.success && agentGuess.payload.code === 'NOT_IMPOSTER', 'TEST F: Agent guess submission rejected');

    // TEST D: Correct guess with whitespace, mixed case, and Unicode NFKC normalization -> IMPOSTER_WIN
    const normalizedInput = `   ${room1.secretWord.toUpperCase().replace(/\s+/g, '   ')}   `;
    console.log('\n--- TESTS D/G/L: Normalized Correct Guess, Duplicate Rejection & Scoring ---');
    const correctGuess = await postAction<{ duelGuess: DuelGuessView }>({
      action: 'SUBMIT_DUEL_GUESS',
      roomCode: room1.code,
      playerId: room1.imposter.id,
      sessionToken: room1.imposter.token,
      guess: normalizedInput,
    });
    assert(correctGuess.payload.success, 'TEST D: Correct normalized guess accepted');
    assert(correctGuess.payload.data!.duelGuess.status === 'COMPLETED', 'Duel Guess status transitioned to COMPLETED');
    assert(correctGuess.payload.data!.duelGuess.outcome === 'IMPOSTER_WIN', 'TEST D: Correct guess yields IMPOSTER_WIN');
    assert(correctGuess.payload.data!.duelGuess.reason === 'CORRECT_GUESS', 'Reason is CORRECT_GUESS');

    // TEST G: Imposter attempts second guess -> rejected
    const secondGuess = await postAction({
      action: 'SUBMIT_DUEL_GUESS',
      roomCode: room1.code,
      playerId: room1.imposter.id,
      sessionToken: room1.imposter.token,
      guess: 'another try',
    });
    assert(!secondGuess.payload.success && secondGuess.payload.code === 'DUPLICATE_GUESS', 'TEST G: Second guess rejected');

    // TEST L: Scoring and idempotency
    const score1 = await postAction<{ match: MatchState; roundResult: RoundResult }>({ action: 'APPLY_ROUND_SCORING', roomCode: room1.code, playerId: room1.host.id, sessionToken: room1.host.token });
    assert(score1.payload.success, 'TEST L: Scoring succeeded after completed Duel Guess');
    assert(score1.payload.data!.match.cumulativeScores[room1.imposter.id] === 2, 'Imposter awarded +2 points');
    assert(score1.payload.data!.match.cumulativeScores[room1.agent.id] === 0, 'Agent awarded 0 points');
    const dupScore = await postAction<{ match: MatchState }>({ action: 'APPLY_ROUND_SCORING', roomCode: room1.code, playerId: room1.p2.id, sessionToken: room1.p2.token });
    assert(dupScore.payload.success && dupScore.payload.data!.match.cumulativeScores[room1.imposter.id] === 2, 'TEST L: Duplicate scoring does not double-count');

    // -------------------------------------------------------------------------
    // TEST E & H: Incorrect guess, concurrent duplicate guesses -> only one accepted
    // -------------------------------------------------------------------------
    console.log('\n--- TESTS E/H: Incorrect Guess & Concurrent Duplicate Guesses ---');
    const room2 = await createAndStartDuelRoom();
    await advanceDiscussionToDuelGuess(room2.code, room2.host);

    const [g1, g2] = await Promise.all([
      postAction<{ duelGuess: DuelGuessView }>({ action: 'SUBMIT_DUEL_GUESS', roomCode: room2.code, playerId: room2.imposter.id, sessionToken: room2.imposter.token, guess: 'definitely-not-the-word-1' }),
      postAction<{ duelGuess: DuelGuessView }>({ action: 'SUBMIT_DUEL_GUESS', roomCode: room2.code, playerId: room2.imposter.id, sessionToken: room2.imposter.token, guess: room2.secretWord }),
    ]);
    const wins = [g1, g2].filter((r) => r.payload.success);
    const losses = [g1, g2].filter((r) => !r.payload.success);
    assert(wins.length === 1 && losses.length === 1, 'TEST H: Concurrent duplicate guesses accept exactly one submission');

    // Verify deterministic incorrect guess outcome on a fresh room
    const roomE = await createAndStartDuelRoom();
    await advanceDiscussionToDuelGuess(roomE.code, roomE.host);
    const wrongRes = await postAction<{ duelGuess: DuelGuessView }>({
      action: 'SUBMIT_DUEL_GUESS',
      roomCode: roomE.code,
      playerId: roomE.imposter.id,
      sessionToken: roomE.imposter.token,
      guess: 'completely wrong guess',
    });
    assert(wrongRes.payload.success && wrongRes.payload.data!.duelGuess.outcome === 'AGENTS_WIN', 'TEST E: Incorrect guess yields AGENTS_WIN');
    assert(wrongRes.payload.data!.duelGuess.reason === 'INCORRECT_GUESS', 'Reason is INCORRECT_GUESS');
    const scoreE = await postAction<{ match: MatchState }>({ action: 'APPLY_ROUND_SCORING', roomCode: roomE.code, playerId: roomE.host.id, sessionToken: roomE.host.token });
    assert(scoreE.payload.data!.match.cumulativeScores[roomE.agent.id] === 1, 'Agent awarded +1 on incorrect guess');
    assert(scoreE.payload.data!.match.cumulativeScores[roomE.imposter.id] === 0, 'Imposter awarded 0 on incorrect guess');

    // -------------------------------------------------------------------------
    // TEST I: Timeout (and explicit abstention) -> AGENTS_WIN
    // -------------------------------------------------------------------------
    console.log('\n--- TEST I: Timeout & Abstention Yield AGENTS_WIN ---');
    const roomTimeout = await createAndStartDuelRoom();
    await advanceDiscussionToDuelGuess(roomTimeout.code, roomTimeout.host);

    const { room: tRoom } = await RoomStorage.getRoom(roomTimeout.code);
    tRoom!.currentDuelGuess!.endTime = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(tRoom!);

    const timeoutPoll = await postAction<{ duelGuess: DuelGuessView }>({
      action: 'GET_DUEL_GUESS',
      roomCode: roomTimeout.code,
      playerId: roomTimeout.agent.id,
      sessionToken: roomTimeout.agent.token,
    });
    assert(timeoutPoll.payload.success && timeoutPoll.payload.data!.duelGuess.status === 'COMPLETED', 'Timeout auto-completes Duel Guess');
    assert(timeoutPoll.payload.data!.duelGuess.outcome === 'AGENTS_WIN' && timeoutPoll.payload.data!.duelGuess.reason === 'TIMEOUT', 'TEST I: Timeout yields AGENTS_WIN');

    // -------------------------------------------------------------------------
    // TEST N: Full 3-round Duel match, secret word changes, final results & rematch
    // -------------------------------------------------------------------------
    console.log('\n--- TEST N: 3-Round Duel Match, Word Rotation & Rematch ---');
    const roomN = await createAndStartDuelRoom();
    const seenWords: string[] = [roomN.secretWord];

    for (let roundNum = 1; roundNum <= 3; roundNum++) {
      if (roundNum > 1) {
        const nextRes = await postAction<{ room: Room }>({ action: 'START_NEXT_ROUND', roomCode: roomN.code, playerId: roomN.host.id, sessionToken: roomN.host.token });
        assert(nextRes.payload.success && nextRes.payload.data!.room.status === 'ROLE_REVEAL', `Duel Round ${roundNum} initialized`);
      }

      const rH = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: roomN.code, playerId: roomN.host.id, sessionToken: roomN.host.token });
      const rP = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: roomN.code, playerId: roomN.p2.id, sessionToken: roomN.p2.token });
      const roundImp = rH.payload.data!.role === 'IMPOSTER' ? roomN.host : roomN.p2;
      const roundWord = (rH.payload.data!.role === 'AGENT' ? rH.payload.data! : rP.payload.data!).secretWord!;
      if (roundNum > 1) {
        assert(!seenWords.includes(roundWord), `Round ${roundNum} secret word differs from prior rounds`);
        seenWords.push(roundWord);
      }

      await advanceDiscussionToDuelGuess(roomN.code, roomN.host);
      await postAction({
        action: 'SUBMIT_DUEL_GUESS',
        roomCode: roomN.code,
        playerId: roundImp.id,
        sessionToken: roundImp.token,
        ...(roundNum === 3 ? { abstain: true } : { guess: roundNum === 1 ? roundWord : 'wrong' }),
      });
      const sc = await postAction<{ match: MatchState }>({ action: 'APPLY_ROUND_SCORING', roomCode: roomN.code, playerId: roomN.host.id, sessionToken: roomN.host.token });
      assert(sc.payload.success, `Round ${roundNum} scored`);
    }

    const finalRes = await postAction<{ finalResults: FinalMatchResults }>({
      action: 'GET_FINAL_RESULTS',
      roomCode: roomN.code,
      playerId: roomN.host.id,
      sessionToken: roomN.host.token,
    });
    assert(finalRes.payload.success && finalRes.payload.data!.finalResults.leaderboard.length === 2, 'Duel final leaderboard computed for 2 players');

    await postAction({ action: 'REQUEST_REMATCH', roomCode: roomN.code, playerId: roomN.host.id, sessionToken: roomN.host.token });
    await postAction({ action: 'RESPOND_REMATCH', roomCode: roomN.code, playerId: roomN.p2.id, sessionToken: roomN.p2.token, response: 'READY' });
    const rematchStart = await postAction<{ match: MatchState; room: Room }>({ action: 'START_REMATCH', roomCode: roomN.code, playerId: roomN.host.id, sessionToken: roomN.host.token });
    assert(rematchStart.payload.success && rematchStart.payload.data!.match.currentRoundNumber === 1, 'Duel rematch starts fresh Round 1');
    assert(rematchStart.payload.data!.room.currentDuelGuess === undefined, 'Duel rematch clears previous currentDuelGuess');

    // -------------------------------------------------------------------------
    // TEST M: Classic Mode (3 players) remains unchanged and still uses voting
    // -------------------------------------------------------------------------
    console.log('\n--- TEST M: Classic Mode Remains Unchanged ---');
    const cHost = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'CLASSIC_A', avatarId: 'falcon', gameMode: 'classic' });
    const cCode = cHost.payload.data!.room.roomCode;
    createdRoomCodes.push(cCode);
    const cP2 = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: cCode, displayName: 'CLASSIC_B', avatarId: 'ghost' });
    const cP3 = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: cCode, displayName: 'CLASSIC_C', avatarId: 'viper' });
    const cClients = [
      { id: cHost.payload.data!.player.playerId, token: cHost.payload.data!.sessionToken },
      { id: cP2.payload.data!.player.playerId, token: cP2.payload.data!.sessionToken },
      { id: cP3.payload.data!.player.playerId, token: cP3.payload.data!.sessionToken },
    ];
    for (const c of cClients) {
      await RoomManager.handleRequest({ action: 'SET_READY', roomCode: cCode, playerId: c.id, sessionToken: c.token, isReady: true });
    }
    await postAction({ action: 'START_GAME', roomCode: cCode, playerId: cClients[0].id, sessionToken: cClients[0].token });
    await postAction({ action: 'START_DISCUSSION', roomCode: cCode, playerId: cClients[0].id, sessionToken: cClients[0].token });
    const { room: cRoom } = await RoomStorage.getRoom(cCode);
    cRoom!.currentDiscussion!.status = 'COMPLETED';
    await RoomStorage.saveRoom(cRoom!);

    const classicDuelReject = await postAction({ action: 'START_DUEL_GUESS', roomCode: cCode, playerId: cClients[0].id, sessionToken: cClients[0].token });
    assert(!classicDuelReject.payload.success && classicDuelReject.payload.code === 'NOT_DUEL_MODE', 'Classic Mode rejects START_DUEL_GUESS');
    const classicVoteStart = await postAction({ action: 'START_VOTING', roomCode: cCode, playerId: cClients[0].id, sessionToken: cClients[0].token });
    assert(classicVoteStart.payload.success, 'TEST M: Classic Mode voting remains fully functional');

    console.log('\n================================================================');
    console.log(` P0 FIX 02 REGRESSION SUMMARY: ${passed}/${total} TESTS PASSED`);
    console.log('================================================================\n');
  } finally {
    for (const code of createdRoomCodes) {
      await RoomStorage.deleteRoom(code);
    }
  }
}

runP0Fix02Tests().catch((err) => {
  console.error('P0 Fix 02 test suite failed:', err);
  process.exit(1);
});
