/**
 * P0 Fix 03 Security Regression Test Suite (Tests A - I)
 * Verifies secure GET_MY_ROLE & Duel state recovery after page refresh across
 * ROLE_REVEAL, DISCUSSION, VOTING (ACTIVE, TIE_DISCUSSION, REVOTE), DUEL_GUESS,
 * plus unauthorized access, cross-player isolation, zero public leaks, and lifecycle endings.
 */

import { RoomStorage } from './storage';
import { handler } from '../../netlify/functions/game';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';
import {
  ApiResponse,
  DuelGuessView,
  PublicVotingState,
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
  awsRequestId: 'p0-fix-03-test',
  logGroupName: '/aws/lambda/game',
  logStreamName: 'p0-fix-03',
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

async function setupClassicRoom(): Promise<{
  code: string;
  host: TestClient;
  agents: TestClient[];
  imposter: TestClient;
  secretWord: string;
}> {
  const h = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'CLASSIC_H', avatarId: 'falcon', gameMode: 'classic' });
  const code = h.payload.data!.room.roomCode;
  createdRoomCodes.push(code);
  const p2 = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: code, displayName: 'CLASSIC_P2', avatarId: 'ghost' });
  const p3 = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: code, displayName: 'CLASSIC_P3', avatarId: 'viper' });

  const clients: TestClient[] = [
    { id: h.payload.data!.player.playerId, token: h.payload.data!.sessionToken, name: 'CLASSIC_H' },
    { id: p2.payload.data!.player.playerId, token: p2.payload.data!.sessionToken, name: 'CLASSIC_P2' },
    { id: p3.payload.data!.player.playerId, token: p3.payload.data!.sessionToken, name: 'CLASSIC_P3' },
  ];

  for (const c of clients) {
    await postAction({ action: 'SET_READY', roomCode: code, playerId: c.id, sessionToken: c.token, isReady: true });
  }
  await postAction({ action: 'START_GAME', roomCode: code, playerId: clients[0].id, sessionToken: clients[0].token });

  const roles = await Promise.all(
    clients.map((c) =>
      postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: code, playerId: c.id, sessionToken: c.token })
    )
  );
  const impIdx = roles.findIndex((r) => r.payload.data!.role === 'IMPOSTER');
  const imposter = clients[impIdx];
  const agents = clients.filter((_, idx) => idx !== impIdx);
  const secretWord = roles.find((r) => r.payload.data!.role === 'AGENT')!.payload.data!.secretWord!;

  return { code, host: clients[0], agents, imposter, secretWord };
}

async function runP0Fix03Tests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 03 REGRESSION SUITE: SECURE ROLE RECOVERY AFTER REFRESH ');
  console.log('================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // TESTS A, B, F, G, H: DISCUSSION recovery + security
    // -------------------------------------------------------------------------
    console.log('--- TESTS A/B/F/G/H: DISCUSSION Role Recovery & Security ---');
    const cRoom = await setupClassicRoom();

    await postAction({ action: 'START_DISCUSSION', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token });

    // TEST A: Agent refreshes during DISCUSSION
    const agentDiscRole = await postAction<RoleRevealData>({
      action: 'GET_MY_ROLE',
      roomCode: cRoom.code,
      playerId: cRoom.agents[0].id,
      sessionToken: cRoom.agents[0].token,
    });
    assert(agentDiscRole.statusCode === 200 && agentDiscRole.payload.success, 'TEST A: Agent GET_MY_ROLE succeeds during DISCUSSION');
    assert(agentDiscRole.payload.data!.role === 'AGENT', 'TEST A: Agent role restored');
    assert(agentDiscRole.payload.data!.secretWord === cRoom.secretWord, 'TEST A: Agent secret word restored');
    assert(Boolean(agentDiscRole.payload.data!.category), 'TEST A: Agent category restored');

    // TEST B: Imposter refreshes during DISCUSSION
    const impDiscRole = await postAction<RoleRevealData>({
      action: 'GET_MY_ROLE',
      roomCode: cRoom.code,
      playerId: cRoom.imposter.id,
      sessionToken: cRoom.imposter.token,
    });
    assert(impDiscRole.statusCode === 200 && impDiscRole.payload.success, 'TEST B: Imposter GET_MY_ROLE succeeds during DISCUSSION');
    assert(impDiscRole.payload.data!.role === 'IMPOSTER', 'TEST B: Imposter role restored');
    assert(impDiscRole.payload.data!.secretWord === null, 'TEST B: Imposter secretWord remains strictly null');
    assert(impDiscRole.payload.data!.category === null, 'TEST B: Imposter category remains strictly null');

    // TEST F: Invalid session returns HTTP 401
    const invalidTokenRes = await postAction({
      action: 'GET_MY_ROLE',
      roomCode: cRoom.code,
      playerId: cRoom.agents[0].id,
      sessionToken: 'sec_forged_invalid_token',
    });
    assert(invalidTokenRes.statusCode === 401 && invalidTokenRes.payload.code === 'UNAUTHORIZED', 'TEST F: Invalid session returns 401 UNAUTHORIZED');

    // TEST G: Player cannot use their own valid token with another player's ID
    const crossPlayerRes = await postAction({
      action: 'GET_MY_ROLE',
      roomCode: cRoom.code,
      playerId: cRoom.agents[0].id, // Target agent's ID
      sessionToken: cRoom.imposter.token, // Imposter's valid sessionToken
    });
    assert(crossPlayerRes.statusCode === 401 && crossPlayerRes.payload.code === 'UNAUTHORIZED', 'TEST G: Cross-player role access rejected with 401');

    // TEST H: Public GET_ROOM never leaks private role info
    const pubRoomRes = await postAction<{ room: Room }>({ action: 'GET_ROOM', roomCode: cRoom.code });
    const pubJson = JSON.stringify(pubRoomRes.payload.data!.room);
    assert(!pubJson.includes('playerRoles'), 'TEST H: Public room never leaks playerRoles');
    assert(!pubJson.includes('imposterPlayerId'), 'TEST H: Public room never leaks imposterPlayerId');
    assert(!pubJson.toLowerCase().includes(cRoom.secretWord.toLowerCase()), 'TEST H: Public room never leaks secretWord');

    // -------------------------------------------------------------------------
    // TESTS C & D: VOTING (ACTIVE, TIE_DISCUSSION, REVOTE) recovery
    // -------------------------------------------------------------------------
    console.log('\n--- TESTS C/D: VOTING / TIE_DISCUSSION / REVOTE Role Recovery ---');
    const { room: internalC } = await RoomStorage.getRoom(cRoom.code);
    internalC!.currentDiscussion!.status = 'COMPLETED';
    internalC!.currentDiscussion!.currentPhase = 'COMPLETED';
    await RoomStorage.saveRoom(internalC!);

    await postAction({ action: 'START_VOTING', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token });

    // TEST C: Agent during ACTIVE VOTING
    const agentVoteRole = await postAction<RoleRevealData>({
      action: 'GET_MY_ROLE',
      roomCode: cRoom.code,
      playerId: cRoom.agents[0].id,
      sessionToken: cRoom.agents[0].token,
    });
    assert(agentVoteRole.payload.success && agentVoteRole.payload.data!.role === 'AGENT' && agentVoteRole.payload.data!.secretWord === cRoom.secretWord, 'TEST C: Agent role & word restored during ACTIVE VOTING');

    // TEST D: Imposter during ACTIVE VOTING
    const impVoteRole = await postAction<RoleRevealData>({
      action: 'GET_MY_ROLE',
      roomCode: cRoom.code,
      playerId: cRoom.imposter.id,
      sessionToken: cRoom.imposter.token,
    });
    assert(impVoteRole.payload.success && impVoteRole.payload.data!.role === 'IMPOSTER' && impVoteRole.payload.data!.secretWord === null, 'TEST D: Imposter role restored during ACTIVE VOTING without secret word');

    // Trigger 3-way tie -> TIE_DISCUSSION
    await postAction({ action: 'SUBMIT_VOTE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: cRoom.agents[0].token, targetPlayerId: cRoom.agents[1].id });
    await postAction({ action: 'SUBMIT_VOTE', roomCode: cRoom.code, playerId: cRoom.agents[1].id, sessionToken: cRoom.agents[1].token, targetPlayerId: cRoom.imposter.id });
    const tieRes = await postAction<{ voting: PublicVotingState }>({ action: 'SUBMIT_VOTE', roomCode: cRoom.code, playerId: cRoom.imposter.id, sessionToken: cRoom.imposter.token, targetPlayerId: cRoom.agents[0].id });
    assert(tieRes.payload.data!.voting.status === 'TIE_DISCUSSION', 'Entered TIE_DISCUSSION');

    const agentTieRole = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: cRoom.agents[0].token });
    const impTieRole = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.imposter.id, sessionToken: cRoom.imposter.token });
    assert(agentTieRole.payload.success && agentTieRole.payload.data!.secretWord === cRoom.secretWord, 'Agent role restored during TIE_DISCUSSION');
    assert(impTieRole.payload.success && impTieRole.payload.data!.secretWord === null, 'Imposter secretWord null during TIE_DISCUSSION');

    // Expire tie discussion -> REVOTE
    const { room: tieExpire } = await RoomStorage.getRoom(cRoom.code);
    tieExpire!.currentVoting!.endTime = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(tieExpire!);
    const revotePoll = await postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: cRoom.code, playerId: cRoom.host.id, sessionToken: cRoom.host.token });
    assert(revotePoll.payload.data!.voting.status === 'REVOTE', 'Entered REVOTE');

    const agentRevoteRole = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: cRoom.agents[0].token });
    const impRevoteRole = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.imposter.id, sessionToken: cRoom.imposter.token });
    assert(agentRevoteRole.payload.success && agentRevoteRole.payload.data!.secretWord === cRoom.secretWord, 'Agent role restored during REVOTE');
    assert(impRevoteRole.payload.success && impRevoteRole.payload.data!.secretWord === null, 'Imposter secretWord null during REVOTE');

    // -------------------------------------------------------------------------
    // TEST I: Completed / Closed / Expired rooms reject active role briefings
    // -------------------------------------------------------------------------
    console.log('\n--- TEST I: Lifecycle Rules on Completed / Closed / Expired Rooms ---');
    const { room: closedRoom } = await RoomStorage.getRoom(cRoom.code);
    closedRoom!.status = 'CLOSED';
    await RoomStorage.saveRoom(closedRoom!);

    const closedRoleRes = await postAction({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: cRoom.agents[0].token });
    assert(!closedRoleRes.payload.success && closedRoleRes.payload.code === 'ROUND_NOT_INITIALIZED', 'TEST I: CLOSED room rejects GET_MY_ROLE');

    closedRoom!.status = 'EXPIRED';
    await RoomStorage.saveRoom(closedRoom!);
    const expiredRoleRes = await postAction({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: cRoom.agents[0].token });
    assert(!expiredRoleRes.payload.success && expiredRoleRes.payload.code === 'ROUND_NOT_INITIALIZED', 'TEST I: EXPIRED room rejects GET_MY_ROLE');

    closedRoom!.status = 'MATCH_COMPLETED';
    await RoomStorage.saveRoom(closedRoom!);
    const completedRoleRes = await postAction({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: cRoom.agents[0].token });
    assert(!completedRoleRes.payload.success && completedRoleRes.payload.code === 'ROUND_NOT_INITIALIZED', 'TEST I: MATCH_COMPLETED room rejects GET_MY_ROLE');

    // Invalid token on CLOSED room still returns 401 UNAUTHORIZED (no status oracle)
    const closedUnauth = await postAction({ action: 'GET_MY_ROLE', roomCode: cRoom.code, playerId: cRoom.agents[0].id, sessionToken: 'wrong' });
    assert(closedUnauth.statusCode === 401 && closedUnauth.payload.code === 'UNAUTHORIZED', 'Unauthorized caller on non-active room still receives 401');

    // -------------------------------------------------------------------------
    // TEST E: Duel Mode Imposter refreshes during DUEL_GUESS
    // -------------------------------------------------------------------------
    console.log('\n--- TEST E: Duel Mode DUEL_GUESS Refresh Recovery ---');
    const dH = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'DUEL_R1', avatarId: 'falcon', gameMode: 'duel' });
    const dCode = dH.payload.data!.room.roomCode;
    createdRoomCodes.push(dCode);
    const dP = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: dCode, displayName: 'DUEL_R2', avatarId: 'ghost' });
    const dHost: TestClient = { id: dH.payload.data!.player.playerId, token: dH.payload.data!.sessionToken, name: 'DUEL_R1' };
    const dP2: TestClient = { id: dP.payload.data!.player.playerId, token: dP.payload.data!.sessionToken, name: 'DUEL_R2' };

    await postAction({ action: 'SET_READY', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token, isReady: true });
    await postAction({ action: 'SET_READY', roomCode: dCode, playerId: dP2.id, sessionToken: dP2.token, isReady: true });
    await postAction({ action: 'START_GAME', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });

    const dRoleH = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });
    const dImp = dRoleH.payload.data!.role === 'IMPOSTER' ? dHost : dP2;
    const dAgent = dRoleH.payload.data!.role === 'IMPOSTER' ? dP2 : dHost;
    const dRoleA = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: dCode, playerId: dAgent.id, sessionToken: dAgent.token });
    const dSecretWord = dRoleA.payload.data!.secretWord!;

    await postAction({ action: 'START_DISCUSSION', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });
    const { room: dDisc } = await RoomStorage.getRoom(dCode);
    dDisc!.currentDiscussion!.status = 'COMPLETED';
    dDisc!.currentDiscussion!.currentPhase = 'COMPLETED';
    await RoomStorage.saveRoom(dDisc!);
    await postAction({ action: 'START_DUEL_GUESS', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });

    // Imposter refreshes: both GET_MY_ROLE and GET_DUEL_GUESS succeed without leaking secret word
    const dImpRoleRefresh = await postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: dCode, playerId: dImp.id, sessionToken: dImp.token });
    assert(dImpRoleRefresh.payload.success && dImpRoleRefresh.payload.data!.role === 'IMPOSTER' && dImpRoleRefresh.payload.data!.secretWord === null, 'TEST E: Duel Imposter GET_MY_ROLE returns null secretWord during DUEL_GUESS');

    const dImpGuessRefresh = await postAction<{ duelGuess: DuelGuessView }>({ action: 'GET_DUEL_GUESS', roomCode: dCode, playerId: dImp.id, sessionToken: dImp.token });
    assert(dImpGuessRefresh.payload.success && dImpGuessRefresh.payload.data!.duelGuess.viewerRole === 'IMPOSTER', 'TEST E: Duel Imposter view restored on refresh');
    assert(dImpGuessRefresh.payload.data!.duelGuess.canSubmitGuess === true, 'TEST E: Duel Imposter can still submit guess after refresh');
    assert(!JSON.stringify(dImpGuessRefresh.payload.data).toLowerCase().includes(dSecretWord.toLowerCase()), 'TEST E: Secret word never leaked in Duel refresh payload');

    console.log('\n================================================================');
    console.log(` P0 FIX 03 REGRESSION SUMMARY: ${passed}/${total} TESTS PASSED`);
    console.log('================================================================\n');
  } finally {
    for (const code of createdRoomCodes) {
      await RoomStorage.deleteRoom(code);
    }
  }
}

runP0Fix03Tests().catch((err) => {
  console.error('P0 Fix 03 test suite failed:', err);
  process.exit(1);
});
