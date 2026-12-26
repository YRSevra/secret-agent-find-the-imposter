/**
 * P0 Fix 04 Security Hardening Regression Test Suite (Tests A - M)
 * Verifies mandatory authentication on GET_DISCUSSION, GET_VOTING, GET_MATCH,
 * GET_SCOREBOARD, and EXPIRE_ROOM, consistent 401/403 status codes, strict stripping
 * of individual secret ballot votes (`roundResult.votes` / `privateVotes`) from all
 * public payloads, and full compatibility with Classic & Duel modes.
 */

import { RoomStorage } from './storage';
import { handler } from '../../netlify/functions/game';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';
import {
  ApiResponse,
  ArchivedMatch,
  DiscussionState,
  DuelGuessView,
  FinalMatchResults,
  MatchState,
  PublicVotingState,
  RoleRevealData,
  Room,
  RoomSessionResult,
  RoundResult,
  ScoreboardEntry,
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
  awsRequestId: 'p0-fix-04-test',
  logGroupName: '/aws/lambda/game',
  logStreamName: 'p0-fix-04',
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
  p2: TestClient;
  p3: TestClient;
  imposter: TestClient;
  agents: TestClient[];
  secretWord: string;
}> {
  const h = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'SEC_HOST', avatarId: 'falcon', gameMode: 'classic' });
  const code = h.payload.data!.room.roomCode;
  createdRoomCodes.push(code);
  const p2Res = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: code, displayName: 'SEC_TWO', avatarId: 'ghost' });
  const p3Res = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: code, displayName: 'SEC_THREE', avatarId: 'viper' });

  const host: TestClient = { id: h.payload.data!.player.playerId, token: h.payload.data!.sessionToken, name: 'SEC_HOST' };
  const p2: TestClient = { id: p2Res.payload.data!.player.playerId, token: p2Res.payload.data!.sessionToken, name: 'SEC_TWO' };
  const p3: TestClient = { id: p3Res.payload.data!.player.playerId, token: p3Res.payload.data!.sessionToken, name: 'SEC_THREE' };

  for (const c of [host, p2, p3]) {
    await postAction({ action: 'SET_READY', roomCode: code, playerId: c.id, sessionToken: c.token, isReady: true });
  }
  await postAction({ action: 'START_GAME', roomCode: code, playerId: host.id, sessionToken: host.token });

  const roles = await Promise.all(
    [host, p2, p3].map((c) => postAction<RoleRevealData>({ action: 'GET_MY_ROLE', roomCode: code, playerId: c.id, sessionToken: c.token }))
  );
  const all = [host, p2, p3];
  const impIdx = roles.findIndex((r) => r.payload.data!.role === 'IMPOSTER');
  const imposter = all[impIdx];
  const agents = all.filter((_, i) => i !== impIdx);
  const secretWord = roles.find((r) => r.payload.data!.role === 'AGENT')!.payload.data!.secretWord!;

  return { code, host, p2, p3, imposter, agents, secretWord };
}

async function runP0Fix04Tests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 04 REGRESSION SUITE: AUTH, VOTE PRIVACY & HARDENING     ');
  console.log('================================================================\n');

  try {
    const room = await setupClassicRoom();
    await postAction({ action: 'START_DISCUSSION', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });

    // -------------------------------------------------------------------------
    // TESTS A, C, D, E, F: Auth enforcement on GET_DISCUSSION, GET_MATCH, GET_SCOREBOARD, EXPIRE_ROOM
    // -------------------------------------------------------------------------
    console.log('--- TESTS A/C/D/E: Mandatory Authentication on Protected Endpoints ---');
    const noAuthDisc = await postAction({ action: 'GET_DISCUSSION', roomCode: room.code });
    assert(noAuthDisc.statusCode === 401 && noAuthDisc.payload.code === 'UNAUTHORIZED', 'TEST A: Unauthenticated GET_DISCUSSION rejected (401)');

    const badAuthDisc = await postAction({ action: 'GET_DISCUSSION', roomCode: room.code, playerId: room.host.id, sessionToken: 'wrong' });
    assert(badAuthDisc.statusCode === 401 && badAuthDisc.payload.code === 'UNAUTHORIZED', 'TEST A: Invalid-token GET_DISCUSSION rejected (401)');

    const noAuthMatch = await postAction({ action: 'GET_MATCH', roomCode: room.code });
    assert(noAuthMatch.statusCode === 401 && noAuthMatch.payload.code === 'UNAUTHORIZED', 'TEST C: Unauthenticated GET_MATCH rejected (401)');

    const badAuthMatch = await postAction({ action: 'GET_MATCH', roomCode: room.code, playerId: room.host.id, sessionToken: 'wrong' });
    assert(badAuthMatch.statusCode === 401 && badAuthMatch.payload.code === 'UNAUTHORIZED', 'TEST C: Invalid-token GET_MATCH rejected (401)');

    const noAuthSb = await postAction({ action: 'GET_SCOREBOARD', roomCode: room.code });
    assert(noAuthSb.statusCode === 401 && noAuthSb.payload.code === 'UNAUTHORIZED', 'TEST D: Unauthenticated GET_SCOREBOARD rejected (401)');

    const badAuthSb = await postAction({ action: 'GET_SCOREBOARD', roomCode: room.code, playerId: room.host.id, sessionToken: 'wrong' });
    assert(badAuthSb.statusCode === 401 && badAuthSb.payload.code === 'UNAUTHORIZED', 'TEST D: Invalid-token GET_SCOREBOARD rejected (401)');

    const noAuthExpire = await postAction({ action: 'EXPIRE_ROOM', roomCode: room.code, inactivityThresholdHours: 0.00001 });
    assert(noAuthExpire.statusCode === 401 && noAuthExpire.payload.code === 'UNAUTHORIZED', 'TEST E: Unauthenticated EXPIRE_ROOM rejected (401)');

    const nonHostExpire = await postAction({
      action: 'EXPIRE_ROOM',
      roomCode: room.code,
      playerId: room.p2.id,
      sessionToken: room.p2.token,
      inactivityThresholdHours: 0.00001,
    });
    assert(nonHostExpire.statusCode === 403 && nonHostExpire.payload.code === 'HOST_ONLY', 'TEST E: Non-host EXPIRE_ROOM rejected (403 HOST_ONLY)');

    // TEST F: Valid room member can access discussion, match, scoreboard
    const validDisc = await postAction<{ discussion: DiscussionState }>({ action: 'GET_DISCUSSION', roomCode: room.code, playerId: room.p2.id, sessionToken: room.p2.token });
    assert(validDisc.statusCode === 200 && validDisc.payload.success, 'TEST F: Valid member can call GET_DISCUSSION');

    // TEST G: Player A cannot impersonate Player B
    const crossDisc = await postAction({ action: 'GET_DISCUSSION', roomCode: room.code, playerId: room.p2.id, sessionToken: room.p3.token });
    assert(crossDisc.statusCode === 401 && crossDisc.payload.code === 'UNAUTHORIZED', 'TEST G: Player cannot impersonate another player on GET_DISCUSSION');
    const crossRole = await postAction({ action: 'GET_MY_ROLE', roomCode: room.code, playerId: room.agents[0].id, sessionToken: room.imposter.token });
    assert(crossRole.statusCode === 401 && crossRole.payload.code === 'UNAUTHORIZED', 'TEST G: Player cannot access another player role');

    // -------------------------------------------------------------------------
    // TESTS B, H, I, J, K: Voting Auth, Secret Ballot Stripping & Revealed Tally
    // -------------------------------------------------------------------------
    console.log('\n--- TESTS B/H/I/J/K: GET_VOTING Auth & Vote Privacy Stripping ---');
    const { room: discDone } = await RoomStorage.getRoom(room.code);
    discDone!.currentDiscussion!.status = 'COMPLETED';
    discDone!.currentDiscussion!.currentPhase = 'COMPLETED';
    await RoomStorage.saveRoom(discDone!);

    await postAction({ action: 'START_VOTING', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });

    const noAuthVote = await postAction({ action: 'GET_VOTING', roomCode: room.code });
    assert(noAuthVote.statusCode === 401 && noAuthVote.payload.code === 'UNAUTHORIZED', 'TEST B: Unauthenticated GET_VOTING rejected (401)');

    const badAuthVote = await postAction({ action: 'GET_VOTING', roomCode: room.code, playerId: room.host.id, sessionToken: 'bad' });
    assert(badAuthVote.statusCode === 401 && badAuthVote.payload.code === 'UNAUTHORIZED', 'TEST B: Invalid-token GET_VOTING rejected (401)');

    // Partial vote submitted -> individual choice must NOT leak before completion
    await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: room.agents[0].id, sessionToken: room.agents[0].token, targetPlayerId: room.imposter.id });
    const midVote = await postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: room.code, playerId: room.imposter.id, sessionToken: room.imposter.token });
    const midVoteJson = JSON.stringify(midVote.payload.data!.voting);
    assert(midVote.statusCode === 200 && midVote.payload.success, 'TEST F: Valid member can call GET_VOTING');
    assert(!midVoteJson.includes('privateVotes') && !midVoteJson.includes('targetPlayerId'), 'TEST I: Active GET_VOTING never reveals individual vote choices');
    assert(midVote.payload.data!.voting.result === undefined, 'TEST I: Active GET_VOTING has no premature result');

    // Finish Round 1 voting -> AGENTS_WIN
    await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: room.agents[1].id, sessionToken: room.agents[1].token, targetPlayerId: room.imposter.id });
    await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: room.imposter.id, sessionToken: room.imposter.token, targetPlayerId: room.agents[0].id });

    // TEST K: Completed voting results still show aggregate voteCounts & outcome
    const doneVote = await postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
    assert(doneVote.payload.data!.voting.status === 'COMPLETED', 'TEST K: Voting completed');
    assert(doneVote.payload.data!.voting.result?.resultStatus === 'AGENTS_WIN', 'TEST K: Completed outcome is AGENTS_WIN');
    assert(doneVote.payload.data!.voting.result?.voteCounts[room.imposter.id] === 2, 'TEST K: Aggregate voteCounts preserved');
    assert(!JSON.stringify(doneVote.payload.data!.voting).includes('privateVotes'), 'TEST K: privateVotes never leaked after completion');

    // Apply Round 1 scoring (internally retains `votes` for SHARP_SHOOTER stats)
    const score1 = await postAction<{ match: MatchState; roundResult: RoundResult }>({
      action: 'APPLY_ROUND_SCORING',
      roomCode: room.code,
      playerId: room.host.id,
      sessionToken: room.host.token,
    });
    assert(score1.payload.success, 'Round 1 scoring succeeded');
    assert(!('votes' in score1.payload.data!.roundResult), 'roundResult.votes stripped from APPLY_ROUND_SCORING response');
    assert(!JSON.stringify(score1.payload.data!.match).includes('voterPlayerId'), 'votes stripped from APPLY_ROUND_SCORING match payload');

    // Verify internal server record STILL retains votes for award computation
    const { room: internalAfterR1 } = await RoomStorage.getRoom(room.code);
    assert((internalAfterR1!.currentMatch!.roundHistory[0].votes?.length || 0) === 3, 'Internal server record preserves votes for award analytics');

    // TEST H: Public GET_ROOM contains ZERO private votes / tokens / role maps
    const pubRoom = await postAction<{ room: Room }>({ action: 'GET_ROOM', roomCode: room.code });
    const pubRoomJson = JSON.stringify(pubRoom.payload.data!.room);
    assert(!pubRoomJson.includes('privateVotes'), 'TEST H: Public GET_ROOM contains no privateVotes');
    assert(!pubRoomJson.includes('voterPlayerId'), 'TEST H: Public GET_ROOM contains no individual vote mappings');
    assert(!pubRoomJson.includes('sessionToken'), 'TEST H: Public GET_ROOM contains no sessionToken');

    // TEST J: GET_MATCH and GET_SCOREBOARD contain no private votes, session tokens, or playerRoles
    const matchRes = await postAction<{ match: MatchState }>({ action: 'GET_MATCH', roomCode: room.code, playerId: room.p2.id, sessionToken: room.p2.token });
    const matchJson = JSON.stringify(matchRes.payload.data!.match);
    assert(matchRes.statusCode === 200 && matchRes.payload.success, 'TEST F: Valid member can call GET_MATCH');
    assert(!matchJson.includes('voterPlayerId') && !matchJson.includes('sessionToken') && !matchJson.includes('playerRoles'), 'TEST J: GET_MATCH contains no votes, session tokens, or playerRoles');

    const sbRes = await postAction<{ scoreboard: ScoreboardEntry[] }>({ action: 'GET_SCOREBOARD', roomCode: room.code, playerId: room.p3.id, sessionToken: room.p3.token });
    const sbJson = JSON.stringify(sbRes.payload.data!.scoreboard);
    assert(sbRes.statusCode === 200 && sbRes.payload.success, 'TEST F: Valid member can call GET_SCOREBOARD');
    assert(!sbJson.includes('voterPlayerId') && !sbJson.includes('sessionToken') && !sbJson.includes('playerRoles'), 'TEST J: GET_SCOREBOARD contains no private session or role data');

    // Play Rounds 2 & 3 to verify GET_FINAL_RESULTS, GET_MATCH_HISTORY, and GET_MATCH_ARCHIVE strip votes
    for (let r = 2; r <= 3; r++) {
      await postAction({ action: 'START_NEXT_ROUND', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
      const { room: rInt } = await RoomStorage.getRoom(room.code);
      const rImp = rInt!.currentRound!.imposterPlayerId;
      const all = [room.host, room.p2, room.p3];
      const rAgents = all.filter((c) => c.id !== rImp);
      const rImpClient = all.find((c) => c.id === rImp)!;
      await postAction({ action: 'START_VOTING', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
      for (const a of rAgents) {
        await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: a.id, sessionToken: a.token, targetPlayerId: rImp });
      }
      await postAction({ action: 'SUBMIT_VOTE', roomCode: room.code, playerId: rImpClient.id, sessionToken: rImpClient.token, targetPlayerId: rAgents[0].id });
      await postAction({ action: 'APPLY_ROUND_SCORING', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
    }

    const finalRes = await postAction<{ finalResults: FinalMatchResults }>({ action: 'GET_FINAL_RESULTS', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
    assert(!JSON.stringify(finalRes.payload.data!.finalResults).includes('voterPlayerId'), 'GET_FINAL_RESULTS strips individual votes');
    assert(finalRes.payload.data!.finalResults.specialAwards.some((a) => a.id === 'SHARP_SHOOTER'), 'SHARP_SHOOTER award still computed from server-side votes');

    const histRes = await postAction<{ roundHistory: RoundResult[] }>({ action: 'GET_MATCH_HISTORY', roomCode: room.code, playerId: room.p2.id, sessionToken: room.p2.token });
    assert(!JSON.stringify(histRes.payload.data!.roundHistory).includes('voterPlayerId'), 'GET_MATCH_HISTORY strips individual votes');

    // Archive via rematch & verify GET_MATCH_ARCHIVE strips votes
    await postAction({ action: 'REQUEST_REMATCH', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
    await postAction({ action: 'RESPOND_REMATCH', roomCode: room.code, playerId: room.p2.id, sessionToken: room.p2.token, response: 'READY' });
    await postAction({ action: 'RESPOND_REMATCH', roomCode: room.code, playerId: room.p3.id, sessionToken: room.p3.token, response: 'READY' });
    await postAction({ action: 'START_REMATCH', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });

    const archRes = await postAction<{ archive: ArchivedMatch[] }>({ action: 'GET_MATCH_ARCHIVE', roomCode: room.code, playerId: room.host.id, sessionToken: room.host.token });
    assert(archRes.payload.data!.archive.length === 1, 'TEST L: Classic rematch archived completed match');
    assert(!JSON.stringify(archRes.payload.data!.archive).includes('voterPlayerId'), 'GET_MATCH_ARCHIVE strips individual votes');

    // -------------------------------------------------------------------------
    // TEST L: Duel Mode remains fully functional with hardened auth
    // -------------------------------------------------------------------------
    console.log('\n--- TEST L: Duel Mode Compatibility ---');
    const dH = await postAction<RoomSessionResult>({ action: 'CREATE_ROOM', displayName: 'DUEL_S1', avatarId: 'falcon', gameMode: 'duel' });
    const dCode = dH.payload.data!.room.roomCode;
    createdRoomCodes.push(dCode);
    const dP = await postAction<RoomSessionResult>({ action: 'JOIN_ROOM', roomCode: dCode, displayName: 'DUEL_S2', avatarId: 'ghost' });
    const dHost: TestClient = { id: dH.payload.data!.player.playerId, token: dH.payload.data!.sessionToken, name: 'DUEL_S1' };
    const dP2: TestClient = { id: dP.payload.data!.player.playerId, token: dP.payload.data!.sessionToken, name: 'DUEL_S2' };

    await postAction({ action: 'SET_READY', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token, isReady: true });
    await postAction({ action: 'SET_READY', roomCode: dCode, playerId: dP2.id, sessionToken: dP2.token, isReady: true });
    await postAction({ action: 'START_GAME', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });
    await postAction({ action: 'START_DISCUSSION', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });

    const { room: dInt } = await RoomStorage.getRoom(dCode);
    dInt!.currentDiscussion!.status = 'COMPLETED';
    dInt!.currentDiscussion!.currentPhase = 'COMPLETED';
    const dImpId = dInt!.currentRound!.imposterPlayerId;
    const dWord = dInt!.currentRound!.secretWord;
    await RoomStorage.saveRoom(dInt!);

    await postAction({ action: 'START_DUEL_GUESS', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });
    const dImpToken = dImpId === dHost.id ? dHost.token : dP2.token;
    const dGuessRes = await postAction<{ duelGuess: DuelGuessView }>({ action: 'SUBMIT_DUEL_GUESS', roomCode: dCode, playerId: dImpId, sessionToken: dImpToken, guess: dWord });
    assert(dGuessRes.payload.success && dGuessRes.payload.data!.duelGuess.outcome === 'IMPOSTER_WIN', 'TEST L: Duel Mode guess resolution still works');
    const dScoreRes = await postAction<{ match: MatchState }>({ action: 'APPLY_ROUND_SCORING', roomCode: dCode, playerId: dHost.id, sessionToken: dHost.token });
    assert(dScoreRes.payload.success && dScoreRes.payload.data!.match.cumulativeScores[dImpId] === 2, 'TEST L: Duel Mode scoring still works');

    console.log('\n================================================================');
    console.log(` P0 FIX 04 REGRESSION SUMMARY: ${passed}/${total} TESTS PASSED`);
    console.log('================================================================\n');
  } finally {
    for (const code of createdRoomCodes) {
      await RoomStorage.deleteRoom(code);
    }
  }
}

runP0Fix04Tests().catch((err) => {
  console.error('P0 Fix 04 test suite failed:', err);
  process.exit(1);
});
