/**
 * P0 Fix 06 Gameplay Reliability & Recovery Regression Test Suite
 *
 * Scope honesty:
 * This suite exercises the authoritative Netlify Function handler and server managers
 * (plus static contract verification of Discussion.tsx / RoundSummary.tsx / RematchLobby.tsx
 * polling/loading guards). React DOM rendering & multi-browser timing still require a real
 * browser/E2E runner (e.g., Playwright or Vitest + React Testing Library), which is not
 * installed in this repository.
 */

import fs from 'fs';
import path from 'path';
import { RoomStorage } from './storage';
import { InstanceRateLimiter } from './rateLimiter';
import { handler } from '../../netlify/functions/game';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';
import {
  ApiResponse,
  DiscussionState,
  DuelGuessView,
  MatchState,
  PublicVotingState,
  RematchState,
  RoleRevealData,
  Room,
  RoomSessionResult,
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
  awsRequestId: 'p0-fix-06-test',
  logGroupName: '/aws/lambda/game',
  logStreamName: 'p0-fix-06',
  getRemainingTimeInMillis: () => 5000,
  done: () => {},
  fail: () => {},
  succeed: () => {},
};

async function postAction<T>(
  body: unknown,
  ip: string = '203.0.16.1'
): Promise<{ statusCode: number; payload: ApiResponse<T> }> {
  const event: HandlerEvent = {
    rawUrl: 'https://secret-agent.netlify.app/.netlify/functions/game',
    rawQuery: '',
    path: '/.netlify/functions/game',
    httpMethod: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-nf-client-connection-ip': ip },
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

async function setupClassicRoom(ipBase: string): Promise<{
  code: string;
  host: TestClient;
  p2: TestClient;
  p3: TestClient;
}> {
  const h = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'REL_HOST', avatarId: 'falcon', gameMode: 'classic' }, `${ipBase}.1`);
  const code = h.payload.data!.room.roomCode;
  createdRoomCodes.push(code);
  const p2Res = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: code, displayName: 'REL_TWO', avatarId: 'ghost' }, `${ipBase}.2`);
  const p3Res = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: code, displayName: 'REL_THREE', avatarId: 'viper' }, `${ipBase}.3`);
  const host: TestClient = { id: h.payload.data!.player.playerId, token: h.payload.data!.sessionToken, name: 'REL_HOST' };
  const p2: TestClient = { id: p2Res.payload.data!.player.playerId, token: p2Res.payload.data!.sessionToken, name: 'REL_TWO' };
  const p3: TestClient = { id: p3Res.payload.data!.player.playerId, token: p3Res.payload.data!.sessionToken, name: 'REL_THREE' };
  for (const c of [host, p2, p3]) {
    await postAction({ action: 'SET_READY', roomCode: code, playerId: c.id, sessionToken: c.token, isReady: true }, `${ipBase}.4`);
  }
  await postAction({ action: 'START_GAME', roomCode: code, playerId: host.id, sessionToken: host.token }, `${ipBase}.4`);
  return { code, host, p2, p3 };
}

async function playClassicToMatchComplete(room: { code: string; host: TestClient; p2: TestClient; p3: TestClient }, ip: string): Promise<void> {
  const all = [room.host, room.p2, room.p3];
  for (let roundNum = 1; roundNum <= 3; roundNum++) {
    if (roundNum > 1) {
      await postAction({ action: 'START_NEXT_ROUND', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token }, ip);
    }
    await postAction({ action: 'START_DISCUSSION', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token }, ip);
    const { room: rInt } = await RoomStorage.getRoom(room.code);
    rInt!.currentDiscussion!.status = 'COMPLETED';
    rInt!.currentDiscussion!.currentPhase = 'COMPLETED';
    const impId = rInt!.currentRound!.imposterPlayerId;
    await RoomStorage.saveRoom(rInt!);

    await postAction({ action: 'START_VOTING', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token }, ip);
    const agents = all.filter((c) => c.id !== impId);
    const imp = all.find((c) => c.id === impId)!;
    for (const a of agents) {
      await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: a.id, sessionToken: a.token, targetPlayerId: impId }, ip);
    }
    await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: imp.id, sessionToken: imp.token, targetPlayerId: agents[0].id }, ip);
    await postAction({ action: 'APPLY_ROUND_SCORING', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token }, ip);
  }
}

async function runP0Fix06Tests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 06 REGRESSION SUITE: GAMEPLAY RELIABILITY & RECOVERY    ');
  console.log('================================================================\n');

  try {
    InstanceRateLimiter.resetForTest();

    // -------------------------------------------------------------------------
    // A/D/E/F/G: Static verification of frontend polling & loading-exit contracts
    // (Honest note: full React DOM testing requires Vitest+RTL or Playwright)
    // -------------------------------------------------------------------------
    console.log('--- FRONTEND WIRING CONTRACT CHECKS (TESTS A, D, E, F, G, J) ---');
    const discSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/Discussion.tsx'), 'utf-8');
    const sumSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/RoundSummary.tsx'), 'utf-8');
    const remSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/RematchLobby.tsx'), 'utf-8');

    assert(discSrc.includes('GameApiService.getDiscussion(code)'), 'TEST A: Discussion.tsx polls GameApiService.getDiscussion(code)');
    assert(discSrc.includes('visibilitychange'), 'Discussion.tsx re-syncs when returning to tab');
    assert(discSrc.includes('isPollingRef') && discSrc.includes('isMountedRef'), 'Discussion.tsx guards overlapping polls and unmount updates');
    assert(discSrc.includes('applyDiscussionState'), 'TEST J: Discussion.tsx guards against stale responses');

    assert(sumSrc.includes('isPollingRef') && sumSrc.includes('isMountedRef'), 'TEST D/E: RoundSummary.tsx guards overlapping polls and unmount updates');
    assert(sumSrc.includes('RETRY LOADING SCORES'), 'TEST E: RoundSummary.tsx exposes recoverable retry action');
    assert((sumSrc.match(/setIsLoading\(false\)/g) || []).length >= 5, 'TEST D/E: RoundSummary.tsx exits loading state on error and success paths');

    assert(remSrc.includes('isPollingRef') && remSrc.includes('isMountedRef'), 'TEST F/G: RematchLobby.tsx guards overlapping polls and unmount updates');
    assert(remSrc.includes('RETRY CONNECTION'), 'TEST G: RematchLobby.tsx exposes recoverable retry action');
    assert((remSrc.match(/setIsLoading\(false\)/g) || []).length >= 4, 'TEST F/G: RematchLobby.tsx exits loading state on error and success paths');

    // -------------------------------------------------------------------------
    // B, C, I, K: Discussion timer expiry, concurrent polls & network interruption
    // -------------------------------------------------------------------------
    console.log('\n--- TESTS B/C/I/K: Discussion Expiry, Concurrency & Recovery ---');
    const cRoom = await setupClassicRoom('203.0.20');
    await postAction({ action: 'START_DISCUSSION', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token }, '203.0.21.1');

    // Expire discussion on server
    const { room: discInt } = await RoomStorage.getRoom(cRoom.code);
    discInt!.currentDiscussion!.endTime = new Date(Date.now() - 5000).toISOString();
    const expectedDiscId = discInt!.currentDiscussion!.discussionId;
    await RoomStorage.saveRoom(discInt!);

    // Inject transient save failure on first expiry attempt to verify recovery
    const origSave = RoomStorage.saveRoom.bind(RoomStorage);
    let injectedFail = 0;
    RoomStorage.saveRoom = async (room, options) => {
      if (injectedFail === 0) {
        injectedFail++;
        return { success: false, error: 'Simulated transient error' };
      }
      return await origSave(room, options);
    };

    let pollA: { statusCode: number; payload: ApiResponse<{ discussion: DiscussionState }> };
    let pollB: { statusCode: number; payload: ApiResponse<{ discussion: DiscussionState }> };
    let pollC: { statusCode: number; payload: ApiResponse<{ discussion: DiscussionState }> };
    try {
      [pollA, pollB, pollC] = await Promise.all([
        postAction<{ discussion: DiscussionState }>({ action: 'GET_DISCUSSION', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token }, '203.0.21.1'),
        postAction<{ discussion: DiscussionState }>({ action: 'GET_DISCUSSION', roomCode: cRoom.code, playerId: cRoom.p2.id, sessionToken: cRoom.p2.token }, '203.0.21.2'),
        postAction<{ discussion: DiscussionState }>({ action: 'GET_DISCUSSION', roomCode: cRoom.code, playerId: cRoom.p3.id, sessionToken: cRoom.p3.token }, '203.0.21.3'),
      ]);
    } finally {
      RoomStorage.saveRoom = origSave;
    }

    assert(injectedFail === 1, 'TEST I: Transient save interruption simulated');
    const okPolls = [pollA, pollB, pollC].filter((r) => r.payload.success && r.payload.data);
    assert(okPolls.length >= 1, 'TEST B/C: Concurrent GET_DISCUSSION polls recovered and succeeded');
    const authoritative = await postAction<{ discussion: DiscussionState }>({ action: 'GET_DISCUSSION', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token }, '203.0.21.4');
    assert(authoritative.payload.data!.discussion.status === 'EXPIRED', 'TEST B: Discussion transitioned to EXPIRED on server');
    assert(authoritative.payload.data!.discussion.discussionId === expectedDiscId, 'TEST C: Single discussionId preserved across concurrent expiry polls');

    // Verify refresh recovery during active voting after expired discussion
    await postAction({ action: 'START_VOTING', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token }, '203.0.21.4');
    const voteCheck = await postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: cRoom.code, playerId: cRoom.p2.id, sessionToken: cRoom.p2.token }, '203.0.21.5');
    assert(voteCheck.payload.success && voteCheck.payload.data!.voting.status === 'ACTIVE', 'TEST K: Classic voting starts cleanly after expired discussion');

    // -------------------------------------------------------------------------
    // H, L: Rematch retry idempotency, expiry CAS, cancelled rejection & Classic flow
    // -------------------------------------------------------------------------
    console.log('\n--- TESTS H/L: Rematch Idempotency, Expiry & Cancelled Protection ---');
    const rRoom = await setupClassicRoom('203.0.22');
    await playClassicToMatchComplete(rRoom, '203.0.23.1');

    // Repeated REQUEST_REMATCH returns same rematchId (no duplicate rematch)
    const req1 = await postAction<{ room: Room; rematch: RematchState }>({ action: 'REQUEST_REMATCH', roomCode: rRoom.code, playerId: rRoom.host.id, sessionToken: rRoom.host.token }, '203.0.23.2');
    const req2 = await postAction<{ room: Room; rematch: RematchState }>({ action: 'REQUEST_REMATCH', roomCode: rRoom.code, playerId: rRoom.host.id, sessionToken: rRoom.host.token }, '203.0.23.2');
    assert(req1.payload.success && req2.payload.success, 'TEST H: Repeated rematch requests succeed idempotently');
    assert(req1.payload.data!.rematch.rematchId === req2.payload.data!.rematch.rematchId, 'TEST H: Retry does not create a duplicate rematch');

    // Cancelled rematch cannot be reopened via RESPOND_REMATCH
    const cancelRes = await postAction({ action: 'CANCEL_REMATCH', roomCode: rRoom.code, playerId: rRoom.host.id, sessionToken: rRoom.host.token }, '203.0.23.2');
    assert(cancelRes.payload.success, 'Host cancelled rematch');
    const respondAfterCancel = await postAction({ action: 'RESPOND_REMATCH', roomCode: rRoom.code, playerId: rRoom.p2.id, sessionToken: rRoom.p2.token, response: 'READY' }, '203.0.23.3');
    assert(!respondAfterCancel.payload.success && respondAfterCancel.payload.code === 'REMATCH_NOT_ACTIVE', 'Cancelled rematch rejects late RESPOND_REMATCH');

    // Expire a new rematch via concurrent GET_REMATCH_STATUS polls
    const req3 = await postAction<{ rematch: RematchState }>({ action: 'REQUEST_REMATCH', roomCode: rRoom.code, playerId: rRoom.host.id, sessionToken: rRoom.host.token }, '203.0.23.4');
    assert(req3.payload.success, 'New rematch initiated after cancellation');
    const { room: expRemRoom } = await RoomStorage.getRoom(rRoom.code);
    expRemRoom!.currentRematch!.expiresAt = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(expRemRoom!);
    const [exp1, exp2] = await Promise.all([
      postAction<{ rematch: RematchState | null; roomStatus: string }>({ action: 'GET_REMATCH_STATUS', roomCode: rRoom.code, playerId: rRoom.host.id, sessionToken: rRoom.host.token }, '203.0.23.5'),
      postAction<{ rematch: RematchState | null; roomStatus: string }>({ action: 'GET_REMATCH_STATUS', roomCode: rRoom.code, playerId: rRoom.p2.id, sessionToken: rRoom.p2.token }, '203.0.23.6'),
    ]);
    assert(exp1.payload.success || exp2.payload.success, 'Concurrent GET_REMATCH_STATUS expiry handled cleanly');
    const afterExp = await postAction<{ rematch: RematchState | null; roomStatus: string }>({ action: 'GET_REMATCH_STATUS', roomCode: rRoom.code, playerId: rRoom.host.id, sessionToken: rRoom.host.token }, '203.0.23.7');
    assert(afterExp.payload.data!.rematch?.status === 'EXPIRED' && afterExp.payload.data!.roomStatus === 'MATCH_COMPLETED', 'Expired rematch reverts room to MATCH_COMPLETED');

    // -------------------------------------------------------------------------
    // M: Duel Mode discussion expiry -> DUEL_GUESS -> scoring remains functional
    // -------------------------------------------------------------------------
    console.log('\n--- TEST M: Duel Mode Full Discussion Expiry -> Duel Guess -> Score ---');
    const dH = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'DUEL_REL1', avatarId: 'falcon', gameMode: 'duel' }, '203.0.24.1');
    const dCode = dH.payload.data!.room.roomCode;
    createdRoomCodes.push(dCode);
    const dP = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: dCode, displayName: 'DUEL_REL2', avatarId: 'ghost' }, '203.0.24.2');
    const dHost: TestClient = { id: dH.payload.data!.player.playerId, token: dH.payload.data!.sessionToken, name: 'DUEL_REL1' };
    const dP2: TestClient = { id: dP.payload.data!.player.playerId, token: dP.payload.data!.sessionToken, name: 'DUEL_REL2' };
    await postAction({ action: 'SET_READY', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token, isReady: true }, '203.0.24.3');
    await postAction({ action: 'SET_READY', roomCode: dCode, playerId: dP2.id, sessionToken: dP2.token, isReady: true }, '203.0.24.3');
    await postAction({ action: 'START_GAME', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token }, '203.0.24.3');
    await postAction({ action: 'START_DISCUSSION', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token }, '203.0.24.3');

    const { room: dDisc } = await RoomStorage.getRoom(dCode);
    dDisc!.currentDiscussion!.endTime = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(dDisc!);
    const dExpired = await postAction<{ discussion: DiscussionState }>({ action: 'GET_DISCUSSION', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token }, '203.0.24.4');
    assert(dExpired.payload.data!.discussion.status === 'EXPIRED', 'TEST M: Duel discussion expires via GET_DISCUSSION');

    const dRole = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token }, '203.0.24.4');
    const dImp = dRole.payload.data!.role === 'IMPOSTER' ? dHost : dP2;
    const dAgent = dRole.payload.data!.role === 'IMPOSTER' ? dP2 : dHost;
    const dStartDuel = await postAction<{ duelGuess: DuelGuessView }>({ action: 'START_DUEL_GUESS', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token }, '203.0.24.4');
    assert(dStartDuel.payload.success, 'TEST M: Duel Guess starts cleanly after expired discussion');
    await postAction({ action: 'SUBMIT_DUEL_GUESS', roomCode: dCode, playerId: dImp.id, sessionToken: dImp.token, guess: 'wrong-answer' }, '203.0.24.5');
    const dScore = await postAction<{ match: MatchState }>({ action: 'APPLY_ROUND_SCORING', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token }, '203.0.24.5');
    assert(dScore.payload.success && dScore.payload.data!.match.cumulativeScores[dAgent.id] === 1, 'TEST M: Duel Mode round scored properly');

    console.log('\n================================================================');
    console.log(` P0 FIX 06 REGRESSION SUMMARY: ${passed}/${total} TESTS PASSED`);
    console.log('================================================================\n');
  } finally {
    InstanceRateLimiter.resetForTest();
    for (const code of createdRoomCodes) {
      await RoomStorage.deleteRoom(code);
    }
  }
}

runP0Fix06Tests().catch((err) => {
  console.error('P0 Fix 06 test suite failed:', err);
  process.exit(1);
});
