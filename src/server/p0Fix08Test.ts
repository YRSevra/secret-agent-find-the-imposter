/**
 * P0 Fix 08 Regression Suite:
 * Final Gameplay Edge Cases, Player Departure, Rematch Lifecycle,
 * Discussion Sanitization (EN/GU/HI), Tailwind Utility Audit & HowToPlay Consistency.
 */

import fs from 'fs';
import path from 'path';
import { RoomManager } from './roomManager';
import { RoomStorage } from './storage';
import { DiscussionManager } from './discussionManager';
import {
  ApiResponse,
  DiscussionState,
  PublicVotingState,
  RematchState,
  Room,
  RoomSessionResult,
} from '../types/game';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string): void {
  if (condition) {
    console.log(`✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${label}`);
    failed++;
  }
}

interface TestPlayer {
  id: string;
  token: string;
  name: string;
}

async function createAndStartClassic(count = 3): Promise<{ code: string; players: TestPlayer[] }> {
  const hostRes = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'P08_HOST',
    avatarId: 'falcon',
    gameMode: 'classic',
  })) as ApiResponse<RoomSessionResult>;
  if (!hostRes.success || !hostRes.data) throw new Error('Failed to create room');
  const code = hostRes.data.room.roomCode;
  const players: TestPlayer[] = [
    { id: hostRes.data.player.playerId, token: hostRes.data.sessionToken, name: 'P08_HOST' },
  ];

  for (let i = 2; i <= count; i++) {
    const j = (await RoomManager.handleRequest({
      action: 'JOIN_ROOM',
      roomCode: code,
      displayName: `P08_P${i}`,
      avatarId: 'ghost',
    })) as ApiResponse<RoomSessionResult>;
    if (!j.success || !j.data) throw new Error(`Failed to join player ${i}`);
    players.push({ id: j.data.player.playerId, token: j.data.sessionToken, name: `P08_P${i}` });
  }

  for (const p of players) {
    await RoomManager.handleRequest({
      action: 'SET_READY',
      roomCode: code,
      playerId: p.id,
      sessionToken: p.token,
      isReady: true,
    });
  }
  await RoomManager.handleRequest({
    action: 'START_GAME',
    roomCode: code,
    playerId: players[0].id,
    sessionToken: players[0].token,
  });
  return { code, players };
}

async function createAndStartDuel(): Promise<{ code: string; players: TestPlayer[] }> {
  const hostRes = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'D08_HOST',
    avatarId: 'falcon',
    gameMode: 'duel',
  })) as ApiResponse<RoomSessionResult>;
  const code = hostRes.data!.room.roomCode;
  const joinRes = (await RoomManager.handleRequest({
    action: 'JOIN_ROOM',
    roomCode: code,
    displayName: 'D08_GUEST',
    avatarId: 'ghost',
  })) as ApiResponse<RoomSessionResult>;
  const players: TestPlayer[] = [
    { id: hostRes.data!.player.playerId, token: hostRes.data!.sessionToken, name: 'D08_HOST' },
    { id: joinRes.data!.player.playerId, token: joinRes.data!.sessionToken, name: 'D08_GUEST' },
  ];
  for (const p of players) {
    await RoomManager.handleRequest({
      action: 'SET_READY',
      roomCode: code,
      playerId: p.id,
      sessionToken: p.token,
      isReady: true,
    });
  }
  await RoomManager.handleRequest({
    action: 'START_GAME',
    roomCode: code,
    playerId: players[0].id,
    sessionToken: players[0].token,
  });
  return { code, players };
}

async function cleanup(code: string): Promise<void> {
  await RoomStorage.deleteRoom(code);
}

async function runTests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 08 REGRESSION SUITE: EDGE CASES, SANITIZATION & POLISH  ');
  console.log('================================================================\n');

  // --- TESTS A, B, F, G: Lobby departure (non-host, host, departed rejected, duplicate) ---
  console.log('--- TESTS A/B/F/G: Lobby Non-Host & Host Departure ---');
  const lobby = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'LOB_HOST',
    avatarId: 'falcon',
    gameMode: 'classic',
  })) as ApiResponse<RoomSessionResult>;
  const lobCode = lobby.data!.room.roomCode;
  const lobHost = { id: lobby.data!.player.playerId, token: lobby.data!.sessionToken };
  const lobP2Res = (await RoomManager.handleRequest({
    action: 'JOIN_ROOM',
    roomCode: lobCode,
    displayName: 'LOB_P2',
    avatarId: 'ghost',
  })) as ApiResponse<RoomSessionResult>;
  const lobP2 = { id: lobP2Res.data!.player.playerId, token: lobP2Res.data!.sessionToken };
  const lobP3Res = (await RoomManager.handleRequest({
    action: 'JOIN_ROOM',
    roomCode: lobCode,
    displayName: 'LOB_P3',
    avatarId: 'viper',
  })) as ApiResponse<RoomSessionResult>;
  const lobP3 = { id: lobP3Res.data!.player.playerId, token: lobP3Res.data!.sessionToken };

  const p2Leave = (await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: lobCode,
    playerId: lobP2.id,
    sessionToken: lobP2.token,
  })) as ApiResponse<{ success: boolean }>;
  assert(p2Leave.success === true, 'TEST A: Non-host left lobby cleanly');
  const { room: postP2Room } = await RoomStorage.getRoom(lobCode);
  assert(
    postP2Room!.players.length === 2 && postP2Room!.hostPlayerId === lobHost.id,
    'TEST A: Remaining count updated and host unchanged'
  );

  // TEST F: Departed player cannot submit actions
  const ghostReady = await RoomManager.handleRequest({
    action: 'SET_READY',
    roomCode: lobCode,
    playerId: lobP2.id,
    sessionToken: lobP2.token,
    isReady: true,
  });
  assert(ghostReady.success === false && ghostReady.code === 'UNAUTHORIZED', 'TEST F: Departed player action rejected');

  // TEST G: Duplicate departure rejected cleanly
  const dupLeave = await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: lobCode,
    playerId: lobP2.id,
    sessionToken: lobP2.token,
  });
  assert(dupLeave.success === false && dupLeave.code === 'UNAUTHORIZED', 'TEST G: Duplicate leave rejected cleanly');

  // TEST B: Host departure transfers leadership to remaining player
  const hostLeave = await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: lobCode,
    playerId: lobHost.id,
    sessionToken: lobHost.token,
  });
  assert(hostLeave.success === true, 'TEST B: Host left lobby cleanly');
  const { room: postHostRoom } = await RoomStorage.getRoom(lobCode);
  assert(
    postHostRoom!.hostPlayerId === lobP3.id && postHostRoom!.players[0].isHost === true,
    'TEST B: Oldest remaining operative promoted to host'
  );
  await cleanup(lobCode);

  // --- TEST C: Active-game departure during Discussion (Agent leaves vs Imposter leaves) ---
  console.log('\n--- TEST C: Active-Game Departure During Discussion ---');
  const discGame = await createAndStartClassic(4);
  await RoomManager.handleRequest({
    action: 'START_DISCUSSION',
    roomCode: discGame.code,
    playerId: discGame.players[0].id,
    sessionToken: discGame.players[0].token,
  });
  const { room: discRoom } = await RoomStorage.getRoom(discGame.code);
  const discImpId = discRoom!.currentRound!.imposterPlayerId;
  const nonImp = discGame.players.find((p) => p.id !== discImpId && p.id !== discGame.players[0].id)!;

  await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: discGame.code,
    playerId: nonImp.id,
    sessionToken: nonImp.token,
  });
  const { room: afterAgentDiscLeave } = await RoomStorage.getRoom(discGame.code);
  assert(
    !afterAgentDiscLeave!.currentDiscussion!.playerOrder.includes(nonImp.id),
    'TEST C: Departed agent pruned from active discussion playerOrder'
  );

  // Now Imposter leaves during discussion -> auto-resolves AGENTS_WIN voting state
  const discImp = discGame.players.find((p) => p.id === discImpId)!;
  await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: discGame.code,
    playerId: discImp.id,
    sessionToken: discImp.token,
  });
  const { room: afterImpDiscLeave } = await RoomStorage.getRoom(discGame.code);
  assert(
    afterImpDiscLeave!.status === 'VOTING' &&
      afterImpDiscLeave!.currentVoting?.status === 'COMPLETED' &&
      afterImpDiscLeave!.currentVoting?.result?.resultStatus === 'AGENTS_WIN',
    'TEST C: Imposter leaving discussion resolves cleanly to completed AGENTS_WIN'
  );
  await cleanup(discGame.code);

  // --- TEST D: Active-game departure during Voting ---
  console.log('\n--- TEST D: Active-Game Departure During Voting ---');
  const voteGame = await createAndStartClassic(4);
  await RoomManager.handleRequest({
    action: 'START_DISCUSSION',
    roomCode: voteGame.code,
    playerId: voteGame.players[0].id,
    sessionToken: voteGame.players[0].token,
  });
  const vRoomPre = (await RoomStorage.getRoom(voteGame.code)).room!;
  vRoomPre.currentDiscussion!.status = 'COMPLETED';
  vRoomPre.currentDiscussion!.currentPhase = 'COMPLETED';
  await RoomStorage.saveRoom(vRoomPre, { expectedVersion: vRoomPre.version });

  await RoomManager.handleRequest({
    action: 'START_VOTING',
    roomCode: voteGame.code,
    playerId: voteGame.players[0].id,
    sessionToken: voteGame.players[0].token,
  });
  const vRoom = (await RoomStorage.getRoom(voteGame.code)).room!;
  const vImpId = vRoom.currentRound!.imposterPlayerId;
  const vAgents = voteGame.players.filter((p) => p.id !== vImpId);
  const vImp = voteGame.players.find((p) => p.id === vImpId)!;

  // 2 agents vote for Imposter; Imposter votes for agent 0; 3rd agent disconnects
  await RoomManager.handleRequest({
    action: 'SUBMIT_VOTE',
    roomCode: voteGame.code,
    playerId: vAgents[0].id,
    sessionToken: vAgents[0].token,
    targetPlayerId: vImpId,
  });
  await RoomManager.handleRequest({
    action: 'SUBMIT_VOTE',
    roomCode: voteGame.code,
    playerId: vAgents[1].id,
    sessionToken: vAgents[1].token,
    targetPlayerId: vImpId,
  });
  await RoomManager.handleRequest({
    action: 'SUBMIT_VOTE',
    roomCode: voteGame.code,
    playerId: vImp.id,
    sessionToken: vImp.token,
    targetPlayerId: vAgents[0].id,
  });

  // Departing 3rd agent triggers automatic tally instead of deadlocking!
  await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: voteGame.code,
    playerId: vAgents[2].id,
    sessionToken: vAgents[2].token,
  });
  const vAfter = (await RoomStorage.getRoom(voteGame.code)).room!;
  assert(
    !vAfter.currentVoting!.eligibleVoterIds.includes(vAgents[2].id) &&
      vAfter.currentVoting!.status === 'COMPLETED' &&
      vAfter.currentVoting!.result?.resultStatus === 'AGENTS_WIN',
    'TEST D: Agent leaving voting prunes roster and auto-tallies remaining votes'
  );
  await cleanup(voteGame.code);

  // --- TEST E: Departure during Duel Guess ---
  console.log('\n--- TEST E: Departure During Duel Guess ---');
  const duelGame = await createAndStartDuel();
  await RoomManager.handleRequest({
    action: 'START_DISCUSSION',
    roomCode: duelGame.code,
    playerId: duelGame.players[0].id,
    sessionToken: duelGame.players[0].token,
  });
  const dRoom = (await RoomStorage.getRoom(duelGame.code)).room!;
  dRoom.currentDiscussion!.status = 'COMPLETED';
  dRoom.currentDiscussion!.currentPhase = 'COMPLETED';
  await RoomStorage.saveRoom(dRoom, { expectedVersion: dRoom.version });
  await RoomManager.handleRequest({
    action: 'START_DUEL_GUESS',
    roomCode: duelGame.code,
    playerId: duelGame.players[0].id,
    sessionToken: duelGame.players[0].token,
  });
  await RoomManager.handleRequest({
    action: 'LEAVE_ROOM',
    roomCode: duelGame.code,
    playerId: duelGame.players[1].id,
    sessionToken: duelGame.players[1].token,
  });
  const dAfter = (await RoomStorage.getRoom(duelGame.code)).room!;
  assert(
    dAfter.status === 'CLOSED',
    'TEST E: Opponent leaving 2P Duel Guess closes room cleanly (no 1-player deadlock)'
  );
  await cleanup(duelGame.code);

  // --- TESTS H, I, J, K: Rematch cancellation, expiry, rejection & concurrent actions ---
  console.log('\n--- TESTS H/I/J/K: Rematch Cancel, Expiry & Concurrency ---');
  const rmGame = await createAndStartClassic(3);
  const rmRoom = (await RoomStorage.getRoom(rmGame.code)).room!;
  rmRoom.status = 'MATCH_COMPLETED';
  rmRoom.currentMatch!.status = 'MATCH_COMPLETED';
  await RoomStorage.saveRoom(rmRoom, { expectedVersion: rmRoom.version });

  const reqRm = (await RoomManager.handleRequest({
    action: 'REQUEST_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  })) as ApiResponse<{ room: Room; rematch: RematchState }>;
  assert(reqRm.success === true, 'Rematch initiated');

  // TEST H: Host cancels rematch
  const cancelRes = (await RoomManager.handleRequest({
    action: 'CANCEL_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  })) as ApiResponse<{ room: Room }>;
  assert(
    cancelRes.success === true && cancelRes.data!.room.status === 'MATCH_COMPLETED',
    'TEST H: Host cancelled rematch and reverted room to MATCH_COMPLETED'
  );

  // TEST J: Cancelled invitation cannot be accepted or started
  const lateAccept = await RoomManager.handleRequest({
    action: 'RESPOND_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[1].id,
    sessionToken: rmGame.players[1].token,
    response: 'READY',
  });
  const lateStart = await RoomManager.handleRequest({
    action: 'START_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  });
  assert(
    lateAccept.success === false && lateAccept.code === 'REMATCH_NOT_ACTIVE',
    'TEST J: Cancelled rematch rejects RESPOND_REMATCH'
  );
  assert(
    lateStart.success === false && lateStart.code === 'REMATCH_NOT_ACTIVE',
    'TEST J: Cancelled rematch rejects START_REMATCH'
  );

  // TEST I: Ready rematch expires when deadline passes
  await RoomManager.handleRequest({
    action: 'REQUEST_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  });
  for (const p of rmGame.players.slice(1)) {
    await RoomManager.handleRequest({
      action: 'RESPOND_REMATCH',
      roomCode: rmGame.code,
      playerId: p.id,
      sessionToken: p.token,
      response: 'READY',
    });
  }
  const expRoom = (await RoomStorage.getRoom(rmGame.code)).room!;
  expRoom.currentRematch!.expiresAt = new Date(Date.now() - 2000).toISOString();
  await RoomStorage.saveRoom(expRoom, { expectedVersion: expRoom.version });

  const startExpired = await RoomManager.handleRequest({
    action: 'START_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  });
  assert(
    startExpired.success === false && startExpired.code === 'REMATCH_EXPIRED',
    'TEST I: Expired READY rematch cannot be started'
  );
  const cancelExpired = await RoomManager.handleRequest({
    action: 'CANCEL_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  });
  assert(
    cancelExpired.success === false && cancelExpired.code === 'REMATCH_EXPIRED',
    'TEST I: Already-expired rematch reports REMATCH_EXPIRED on cancel'
  );

  // TEST K: Concurrent accept & cancel race settles consistently
  await RoomManager.handleRequest({
    action: 'REQUEST_REMATCH',
    roomCode: rmGame.code,
    playerId: rmGame.players[0].id,
    sessionToken: rmGame.players[0].token,
  });
  await Promise.all([
    RoomManager.handleRequest({
      action: 'RESPOND_REMATCH',
      roomCode: rmGame.code,
      playerId: rmGame.players[1].id,
      sessionToken: rmGame.players[1].token,
      response: 'READY',
    }),
    RoomManager.handleRequest({
      action: 'CANCEL_REMATCH',
      roomCode: rmGame.code,
      playerId: rmGame.players[0].id,
      sessionToken: rmGame.players[0].token,
    }),
  ]);
  const racedRoom = (await RoomStorage.getRoom(rmGame.code)).room!;
  assert(
    racedRoom.status === 'MATCH_COMPLETED' ||
      racedRoom.status === 'REMATCH_PENDING' ||
      racedRoom.status === 'REMATCH_READY',
    'TEST K: Concurrent accept & cancel leaves room in a valid authoritative state'
  );
  await cleanup(rmGame.code);

  // --- TESTS L & M: Discussion sanitization & multilingual preservation ---
  console.log('\n--- TESTS L/M: Discussion Sanitization & Multilingual Text ---');
  const scriptClean = DiscussionManager.sanitizeText(
    '<script>alert("xss")</script><b>Hello</b> & "world" \'ok\' 5 < 10'
  );
  assert(!scriptClean.includes('<script') && !scriptClean.includes('alert('), 'TEST L: Script block removed');
  assert(!scriptClean.includes('<b>') && !scriptClean.includes('</b>'), 'TEST L: HTML tags removed');
  assert(
    scriptClean.includes('Hello & "world" \'ok\' 5 < 10'),
    'TEST L: Safe punctuation and comparisons preserved without double-escaping'
  );
  assert(!scriptClean.includes('&amp;') && !scriptClean.includes('&#39;'), 'TEST L: No HTML entity double-encoding');

  const gujarati = 'શું આ જગ્યા ભારતમાં છે?';
  const hindi = 'क्या यह घर के अंदर है?';
  assert(
    DiscussionManager.sanitizeText(gujarati) === gujarati.normalize('NFC'),
    'TEST M: Gujarati text preserved accurately'
  );
  assert(
    DiscussionManager.sanitizeText(hindi) === hindi.normalize('NFC'),
    'TEST M: Hindi text preserved accurately'
  );

  // --- TEST N: Tailwind utility definitions verified ---
  console.log('\n--- TEST N: Tailwind & Design System Utility Verification ---');
  const twConfig = fs.readFileSync(path.resolve(process.cwd(), 'tailwind.config.js'), 'utf-8');
  const dsCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/design-system.css'), 'utf-8');
  assert(
    twConfig.includes("danger: 'rgb(var(--c-danger) / <alpha-value>)'") && dsCss.includes('--c-danger:'),
    'TEST N: agency-danger defined via CSS variable in tailwind.config.js & design-system.css'
  );
  assert(twConfig.includes("'spin-slow':"), 'TEST N: animate-spin-slow defined in tailwind.config.js');
  assert(twConfig.includes("'fade-in':"), 'TEST N: animate-fade-in defined in tailwind.config.js');
  assert(dsCss.includes('.animate-in'), 'TEST N: .animate-in defined in design-system.css');
  assert(dsCss.includes('.scrollbar-none'), 'TEST N: .scrollbar-none defined in design-system.css');

  // --- TEST O: HowToPlay rules match live server implementation ---
  console.log('\n--- TEST O: HowToPlay Content Accuracy ---');
  const htp = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/HowToPlay.tsx'), 'utf-8');
  assert(!htp.includes('+100 PTS'), 'TEST O: Legacy +100 PTS copy removed');
  assert(!htp.includes('+200 PTS'), 'TEST O: Legacy +200 PTS copy removed');
  assert(!htp.includes('Hail Mary'), 'TEST O: Legacy Hail Mary rule removed');
  assert(!htp.includes('CLUE CARDS MATRIX'), 'TEST O: Legacy Duel Clue Cards copy removed');
  assert(!htp.includes('Call Bluff'), 'TEST O: Legacy Call Bluff copy removed');
  assert(htp.includes('+1 PT') && htp.includes('+2 PTS'), 'TEST O: Accurate +1 PT / +2 PTS scoring shown');
  assert(htp.includes('90-second') && htp.includes('45-second') && htp.includes('30-second'), 'TEST O: Accurate timers shown');

  // --- TEST P: Classic & Duel sanity smoke ---
  console.log('\n--- TEST P: Classic & Duel Smoke After P0 Fix 08 ---');
  const cSmoke = await createAndStartClassic(3);
  const startDisc = (await RoomManager.handleRequest({
    action: 'START_DISCUSSION',
    roomCode: cSmoke.code,
    playerId: cSmoke.players[0].id,
    sessionToken: cSmoke.players[0].token,
  })) as ApiResponse<{ discussion: DiscussionState }>;
  assert(startDisc.success === true, 'TEST P: Classic discussion starts normally');
  const dRoomS = (await RoomStorage.getRoom(cSmoke.code)).room!;
  dRoomS.currentDiscussion!.status = 'COMPLETED';
  dRoomS.currentDiscussion!.currentPhase = 'COMPLETED';
  await RoomStorage.saveRoom(dRoomS, { expectedVersion: dRoomS.version });
  const startVote = (await RoomManager.handleRequest({
    action: 'START_VOTING',
    roomCode: cSmoke.code,
    playerId: cSmoke.players[0].id,
    sessionToken: cSmoke.players[0].token,
  })) as ApiResponse<{ voting: PublicVotingState }>;
  assert(startVote.success === true, 'TEST P: Classic voting starts normally');
  await cleanup(cSmoke.code);

  console.log('\n================================================================');
  console.log(` P0 FIX 08 REGRESSION SUMMARY: ${passed}/${passed + failed} TESTS PASSED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal P0 Fix 08 test error:', err);
  process.exit(1);
});
