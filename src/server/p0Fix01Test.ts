/**
 * P0 Fix 01 Regression Test Suite
 * Verifies voting expiration deadlock fix, TIE_DISCUSSION -> REVOTE auto-transition,
 * premature scoring rejection, concurrent GET_VOTING safety, and polling recovery.
 */

import { RoomManager } from './roomManager';
import { RoomStorage } from './storage';
import { handler } from '../../netlify/functions/game';
import type { HandlerEvent, HandlerContext, HandlerResponse } from '@netlify/functions';
import {
  ApiResponse,
  MatchState,
  PublicVotingState,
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
  awsRequestId: 'p0-fix-01-test',
  logGroupName: '/aws/lambda/game',
  logStreamName: 'p0-fix-01',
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

async function setup3PlayerVotingRoom(): Promise<{
  code: string;
  host: TestClient;
  p2: TestClient;
  p3: TestClient;
  imposter: TestClient;
  agents: TestClient[];
}> {
  const hostRes = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'HOST_ALPHA',
    avatarId: 'falcon',
    gameMode: 'classic',
  })) as ApiResponse<RoomSessionResult>;
  assert(hostRes.success && Boolean(hostRes.data), 'Setup: created 3-player room');

  const code = hostRes.data!.room.roomCode;
  createdRoomCodes.push(code);

  const p2Res = (await RoomManager.handleRequest({
    action: 'JOIN_ROOM',
    roomCode: code,
    displayName: 'AGENT_BRAVO',
    avatarId: 'ghost',
  })) as ApiResponse<RoomSessionResult>;
  const p3Res = (await RoomManager.handleRequest({
    action: 'JOIN_ROOM',
    roomCode: code,
    displayName: 'AGENT_CHARLIE',
    avatarId: 'viper',
  })) as ApiResponse<RoomSessionResult>;

  const host: TestClient = {
    id: hostRes.data!.player.playerId,
    token: hostRes.data!.sessionToken,
    name: 'HOST_ALPHA',
  };
  const p2: TestClient = {
    id: p2Res.data!.player.playerId,
    token: p2Res.data!.sessionToken,
    name: 'AGENT_BRAVO',
  };
  const p3: TestClient = {
    id: p3Res.data!.player.playerId,
    token: p3Res.data!.sessionToken,
    name: 'AGENT_CHARLIE',
  };

  for (const client of [host, p2, p3]) {
    await RoomManager.handleRequest({
      action: 'SET_READY',
      roomCode: code,
      playerId: client.id,
      sessionToken: client.token,
      isReady: true,
    });
  }

  await RoomManager.handleRequest({
    action: 'START_GAME',
    roomCode: code,
    playerId: host.id,
    sessionToken: host.token,
  });

  const startDisc = await RoomManager.handleRequest({
    action: 'START_DISCUSSION',
    roomCode: code,
    playerId: host.id,
    sessionToken: host.token,
  });
  assert(startDisc.success, 'Setup: discussion started');

  // Complete discussion timer so START_VOTING is permitted
  const { room: discRoom } = await RoomStorage.getRoom(code);
  discRoom!.currentDiscussion!.status = 'COMPLETED';
  discRoom!.currentDiscussion!.currentPhase = 'COMPLETED';
  await RoomStorage.saveRoom(discRoom!);

  const startVote = await RoomManager.handleRequest({
    action: 'START_VOTING',
    roomCode: code,
    playerId: host.id,
    sessionToken: host.token,
  });
  assert(startVote.success, 'Setup: voting started');

  const { room: internal } = await RoomStorage.getRoom(code);
  const imposterId = internal!.currentRound!.imposterPlayerId;
  const all = [host, p2, p3];
  const imposter = all.find((c) => c.id === imposterId)!;
  const agents = all.filter((c) => c.id !== imposterId);

  return { code, host, p2, p3, imposter, agents };
}

async function runP0Fix01Tests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 01 REGRESSION SUITE: VOTING DEADLOCK & PREMATURE SCORING');
  console.log('================================================================\n');

  try {
    // -------------------------------------------------------------------------
    // TEST A: Voting expires at 00:00 without all players voting
    // -------------------------------------------------------------------------
    console.log('--- TEST A: Partial Voting Expires Automatically at 00:00 ---');
    const roomA = await setup3PlayerVotingRoom();

    // Only 1 agent votes (targets the imposter); 2 players abstain
    const partialVote = await postAction<{ voting: PublicVotingState }>({
      action: 'SUBMIT_VOTE',
      roomCode: roomA.code,
      playerId: roomA.agents[0].id,
      sessionToken: roomA.agents[0].token,
      targetPlayerId: roomA.imposter.id,
    });
    assert(partialVote.statusCode === 200 && partialVote.payload.success, 'Partial ballot submitted');
    assert(partialVote.payload.data!.voting.status === 'ACTIVE', 'Voting remains ACTIVE while ballots are incomplete');

    // Scoring during ACTIVE voting must be rejected
    const activeScore = await postAction<unknown>({
      action: 'APPLY_ROUND_SCORING',
      roomCode: roomA.code,
      playerId: roomA.host.id,
      sessionToken: roomA.host.token,
    });
    assert(!activeScore.payload.success, 'TEST A/D: Scoring rejected during ACTIVE voting');
    assert(activeScore.payload.code === 'VOTING_NOT_CONCLUDED', 'Returns VOTING_NOT_CONCLUDED during ACTIVE voting');

    // Expire voting deadline
    const { room: internalA } = await RoomStorage.getRoom(roomA.code);
    internalA!.currentVoting!.endTime = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(internalA!);

    // Poll GET_VOTING (same call Voting.tsx now makes)
    const expiredVoteRes = await postAction<{ voting: PublicVotingState }>({
      action: 'GET_VOTING',
      roomCode: roomA.code,
      playerId: roomA.host.id,
      sessionToken: roomA.host.token,
    });
    assert(expiredVoteRes.statusCode === 200 && expiredVoteRes.payload.success, 'GET_VOTING succeeded after expiry');
    assert(expiredVoteRes.payload.data!.voting.status === 'COMPLETED', 'Backend auto-completed expired voting');
    assert(expiredVoteRes.payload.data!.voting.result?.abstentions === 2, 'Recorded 2 abstentions');
    assert(expiredVoteRes.payload.data!.voting.result?.resultStatus === 'AGENTS_WIN', 'Decisive single ballot resolved as AGENTS_WIN');

    // -------------------------------------------------------------------------
    // TEST B, C, D, E: Tie -> TIE_DISCUSSION -> Rejected Premature Scoring -> REVOTE -> Completed Scoring
    // -------------------------------------------------------------------------
    console.log('\n--- TEST B: Initial Vote Tie Triggers TIE_DISCUSSION ---');
    const roomB = await setup3PlayerVotingRoom();

    // 3-way tie (each player votes for someone else)
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomB.code, playerId: roomB.host.id, sessionToken: roomB.host.token, targetPlayerId: roomB.p2.id });
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomB.code, playerId: roomB.p2.id, sessionToken: roomB.p2.token, targetPlayerId: roomB.p3.id });
    const tieVoteRes = await postAction<{ voting: PublicVotingState }>({
      action: 'SUBMIT_VOTE',
      roomCode: roomB.code,
      playerId: roomB.p3.id,
      sessionToken: roomB.p3.token,
      targetPlayerId: roomB.host.id,
    });
    assert(tieVoteRes.payload.data!.voting.status === 'TIE_DISCUSSION', 'Initial 3-way tie transitions to TIE_DISCUSSION');
    assert(tieVoteRes.payload.data!.voting.result?.resultStatus === 'TIE', 'Tie resultStatus is TIE');
    assert(tieVoteRes.payload.data!.voting.result?.actualImposterId === undefined, 'Imposter identity stays hidden during TIE_DISCUSSION');

    console.log('\n--- TEST D: Scoring Rejected During TIE_DISCUSSION ---');
    const prematureScore = await postAction<unknown>({
      action: 'APPLY_ROUND_SCORING',
      roomCode: roomB.code,
      playerId: roomB.imposter.id,
      sessionToken: roomB.imposter.token,
    });
    assert(!prematureScore.payload.success, 'Premature scoring request rejected during TIE_DISCUSSION');
    assert(prematureScore.payload.code === 'VOTING_NOT_CONCLUDED', 'Returns VOTING_NOT_CONCLUDED during TIE_DISCUSSION');
    assert(prematureScore.statusCode === 400, 'Function returns HTTP 400 for premature scoring');

    const { room: afterPremature } = await RoomStorage.getRoom(roomB.code);
    assert(afterPremature!.status === 'VOTING', 'Room remains in VOTING status after rejected scoring');
    assert((afterPremature!.currentMatch?.roundHistory.length || 0) === 0, 'No round result written to match history');
    const totalPointsAwarded = Object.values(afterPremature!.currentMatch?.cumulativeScores || {}).reduce((a, b) => a + b, 0);
    assert(totalPointsAwarded === 0, 'Zero points awarded during TIE_DISCUSSION');

    console.log('\n--- TEST C: Expired TIE_DISCUSSION Automatically Triggers REVOTE ---');
    afterPremature!.currentVoting!.endTime = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(afterPremature!);

    // Simulate concurrent GET_VOTING polls from all 3 players at 00:00
    const [poll1, poll2, poll3] = await Promise.all([
      postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: roomB.code, playerId: roomB.host.id, sessionToken: roomB.host.token }),
      postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: roomB.code, playerId: roomB.p2.id, sessionToken: roomB.p2.token }),
      postAction<{ voting: PublicVotingState }>({ action: 'GET_VOTING', roomCode: roomB.code, playerId: roomB.p3.id, sessionToken: roomB.p3.token }),
    ]);

    const successfulPolls = [poll1, poll2, poll3].filter((r) => r.payload.success && r.payload.data);
    assert(successfulPolls.length >= 1, 'At least one concurrent GET_VOTING poll transitioned to REVOTE');

    const authoritativePoll = await postAction<{ voting: PublicVotingState }>({
      action: 'GET_VOTING',
      roomCode: roomB.code,
      playerId: roomB.host.id,
      sessionToken: roomB.host.token,
    });
    const revoteState = authoritativePoll.payload.data!.voting;
    assert(revoteState.status === 'REVOTE', 'TIE_DISCUSSION expiry automatically triggered REVOTE');
    assert(revoteState.isRevote === true, 'Revote flag is true');
    for (const r of successfulPolls) {
      assert(
        r.payload.data!.voting.votingId === revoteState.votingId,
        'Concurrent poll matches single authoritative revote votingId (no duplicate transition)'
      );
    }

    console.log('\n--- TEST E: Completed Revote Produces Decisive Result & Scoring ---');
    // Both agents vote for imposter; imposter votes for agent[0]
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomB.code, playerId: roomB.agents[0].id, sessionToken: roomB.agents[0].token, targetPlayerId: roomB.imposter.id });
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomB.code, playerId: roomB.agents[1].id, sessionToken: roomB.agents[1].token, targetPlayerId: roomB.imposter.id });
    const finalRevoteRes = await postAction<{ voting: PublicVotingState }>({
      action: 'SUBMIT_VOTE',
      roomCode: roomB.code,
      playerId: roomB.imposter.id,
      sessionToken: roomB.imposter.token,
      targetPlayerId: roomB.agents[0].id,
    });
    assert(finalRevoteRes.payload.data!.voting.status === 'COMPLETED', 'Completed revote sets status to COMPLETED');
    assert(finalRevoteRes.payload.data!.voting.result?.resultStatus === 'AGENTS_WIN', 'Revote resolves to AGENTS_WIN');

    const scoreRes = await postAction<{ match: MatchState; roundResult: RoundResult }>({
      action: 'APPLY_ROUND_SCORING',
      roomCode: roomB.code,
      playerId: roomB.host.id,
      sessionToken: roomB.host.token,
    });
    assert(scoreRes.statusCode === 200 && scoreRes.payload.success, 'Legitimate scoring after completed revote succeeds');
    assert(scoreRes.payload.data!.roundResult.outcome === 'AGENTS_WIN', 'Round outcome recorded as AGENTS_WIN');
    for (const agent of roomB.agents) {
      assert(scoreRes.payload.data!.match.cumulativeScores[agent.id] === 1, `Agent ${agent.name} awarded +1 point`);
    }
    assert(scoreRes.payload.data!.match.cumulativeScores[roomB.imposter.id] === 0, 'Imposter awarded 0 points');

    // Duplicate scoring remains idempotent
    const dupScoreRes = await postAction<{ match: MatchState; roundResult: RoundResult }>({
      action: 'APPLY_ROUND_SCORING',
      roomCode: roomB.code,
      playerId: roomB.p2.id,
      sessionToken: roomB.p2.token,
    });
    assert(dupScoreRes.payload.success, 'Duplicate scoring call returns idempotent success');
    assert(dupScoreRes.payload.data!.match.roundHistory.length === 1, 'Duplicate scoring does not add a second round record');
    assert(dupScoreRes.payload.data!.match.cumulativeScores[roomB.agents[0].id] === 1, 'Scores are not double-counted');

    // -------------------------------------------------------------------------
    // TEST F: Temporary polling failure & recovery without duplicate transitions
    // -------------------------------------------------------------------------
    console.log('\n--- TEST F: Temporary Polling Failure Recovery Without Duplicate Transitions ---');
    const roomF = await setup3PlayerVotingRoom();

    // First vote tie -> TIE_DISCUSSION
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomF.code, playerId: roomF.host.id, sessionToken: roomF.host.token, targetPlayerId: roomF.p2.id });
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomF.code, playerId: roomF.p2.id, sessionToken: roomF.p2.token, targetPlayerId: roomF.p3.id });
    await postAction({ action: 'SUBMIT_VOTE', roomCode: roomF.code, playerId: roomF.p3.id, sessionToken: roomF.p3.token, targetPlayerId: roomF.host.id });

    const { room: internalF } = await RoomStorage.getRoom(roomF.code);
    internalF!.currentVoting!.endTime = new Date(Date.now() - 5000).toISOString();
    await RoomStorage.saveRoom(internalF!);

    // Simulate a temporary malformed/failed save during poll (first save attempt conflicts)
    const originalSaveRoom = RoomStorage.saveRoom.bind(RoomStorage);
    let injectedFailureCount = 0;
    RoomStorage.saveRoom = async (room, options) => {
      if (injectedFailureCount === 0) {
        injectedFailureCount++;
        return { success: false, error: 'Simulated transient network/CAS error' };
      }
      return await originalSaveRoom(room, options);
    };

    let recoveryRes: { statusCode: number; payload: ApiResponse<{ voting: PublicVotingState }> };
    try {
      recoveryRes = await postAction<{ voting: PublicVotingState }>({
        action: 'GET_VOTING',
        roomCode: roomF.code,
        playerId: roomF.host.id,
        sessionToken: roomF.host.token,
      });
    } finally {
      RoomStorage.saveRoom = originalSaveRoom;
    }

    assert(injectedFailureCount === 1, 'Transient save failure was injected on first attempt');
    assert(recoveryRes.payload.success, 'GET_VOTING recovered after transient save failure');
    assert(recoveryRes.payload.data!.voting.status === 'REVOTE', 'Recovered poll persisted REVOTE cleanly');

    // Subsequent poll returns the exact same revote votingId (no duplicate transition)
    const nextPollRes = await postAction<{ voting: PublicVotingState }>({
      action: 'GET_VOTING',
      roomCode: roomF.code,
      playerId: roomF.p2.id,
      sessionToken: roomF.p2.token,
    });
    assert(
      nextPollRes.payload.data!.voting.votingId === recoveryRes.payload.data!.voting.votingId,
      'Subsequent poll after recovery preserves identical revote votingId'
    );

    // Invalid action / bad poll followed by valid poll remains recoverable
    const badPoll = await postAction<unknown>({
      action: 'GET_VOTING',
      roomCode: roomF.code,
      playerId: roomF.host.id,
      sessionToken: 'invalid_temp_token',
    });
    assert(badPoll.statusCode === 401 && !badPoll.payload.success, 'Unauthorized poll rejected with 401');
    const postBadPoll = await postAction<{ voting: PublicVotingState }>({
      action: 'GET_VOTING',
      roomCode: roomF.code,
      playerId: roomF.host.id,
      sessionToken: roomF.host.token,
    });
    assert(postBadPoll.statusCode === 200 && postBadPoll.payload.success, 'Valid poll succeeds immediately after failed poll');
    assert(
      postBadPoll.payload.data!.voting.votingId === recoveryRes.payload.data!.voting.votingId,
      'State unchanged after rejected poll'
    );

    console.log('\n================================================================');
    console.log(` P0 FIX 01 REGRESSION SUMMARY: ${passed}/${total} TESTS PASSED`);
    console.log('================================================================\n');
  } finally {
    for (const code of createdRoomCodes) {
      await RoomStorage.deleteRoom(code);
    }
  }
}

runP0Fix01Tests().catch((err) => {
  console.error('P0 Fix 01 test suite failed:', err);
  process.exit(1);
});
