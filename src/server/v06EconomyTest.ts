/**
 * V0.6.0 Economy, Rewards, Shop, Missions, Achievements, Leaderboard & Security Suite
 */
import fs from 'node:fs';
import path from 'node:path';
import { EconomyManager } from './economyManager';
import { EconomyStorage } from './economyStorage';
import { RoomManager } from './roomManager';
import { RoomStorage } from './storage';
import { ApiResponse, Room } from '../types/game';
import { LeaderboardEntry, PublicPlayerProfile, RewardSettlementSummary } from '../types/economy';

const TMP_ROOM_FILE = path.resolve(process.cwd(), '.netlify/v06-test-rooms.json');
const TMP_ECO_FILE = path.resolve(process.cwd(), '.netlify/v06-test-eco.json');
process.env.LOCAL_STORE_FILE = TMP_ROOM_FILE;
process.env.LOCAL_ECONOMY_STORE_FILE = TMP_ECO_FILE;
process.env.NETLIFY = '';
process.env.NETLIFY_SITE_ID = '';
process.env.NETLIFY_BLOBS_TOKEN = '';

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string): void {
  if (cond) {
    console.log(`✅ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${msg}`);
    failed++;
  }
}

async function run() {
  console.log('\n================================================================');
  console.log(' V0.6.0 ECONOMY, REWARDS, SHOP & SECURITY VERIFICATION SUITE    ');
  console.log('================================================================\n');

  if (fs.existsSync(TMP_ROOM_FILE)) fs.rmSync(TMP_ROOM_FILE, { force: true });
  if (fs.existsSync(TMP_ECO_FILE)) fs.rmSync(TMP_ECO_FILE, { force: true });

  // 1. Guest creation & hashed credential storage
  const created = (await EconomyManager.handleRequest({
    action: 'ECO_CREATE_GUEST',
    displayName: 'DETECTIVE_A',
  })) as ApiResponse<{ profile: PublicPlayerProfile; accountToken: string; recoveryCode: string }>;
  assert(created.success === true && Boolean(created.data), 'Guest profile created');
  const acctA = created.data!.profile.accountId;
  let tokenA = created.data!.accountToken;
  const recA = created.data!.recoveryCode;
  assert(created.data!.profile.coins === 120 && created.data!.profile.gems === 5, 'Starter grant applied (120 coins, 5 gems)');

  // Verify raw tokens & recovery code are NOT stored in plain text
  const rawStored = (await EconomyStorage.getProfile(acctA)).profile!;
  assert(rawStored.tokenHash !== tokenA && rawStored.tokenHash.length === 64, 'accountToken stored ONLY as SHA-256 hash');
  assert(rawStored.recoveryCodeHash !== recA && rawStored.recoveryCodeHash.length === 64, 'recoveryCode stored ONLY as SHA-256 hash');

  // 2. Auth guards
  const badAuth = await EconomyManager.handleRequest({
    action: 'ECO_GET_PROFILE',
    accountId: acctA,
    accountToken: 'atok_forged',
  });
  assert(badAuth.success === false && badAuth.code === 'UNAUTHORIZED', 'Forged accountToken rejected (401)');

  // 3. Account recovery rotates token
  const recovered = (await EconomyManager.handleRequest({
    action: 'ECO_RECOVER_ACCOUNT',
    recoveryCode: recA,
  })) as ApiResponse<{ profile: PublicPlayerProfile; accountToken: string }>;
  assert(recovered.success === true && recovered.data!.accountToken !== tokenA, 'Recovery code restores profile & rotates token');
  const oldTokenTry = await EconomyManager.handleRequest({
    action: 'ECO_GET_PROFILE',
    accountId: acctA,
    accountToken: tokenA,
  });
  assert(oldTokenTry.success === false && oldTokenTry.code === 'UNAUTHORIZED', 'Old rotated token rejected after recovery');
  tokenA = recovered.data!.accountToken;

  // 4. Create a verified completed Duel match in isolated storage
  const createRoom = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'DETECTIVE_A',
    avatarId: 'eagle',
    gameMode: 'duel',
  })) as ApiResponse<{ room: Room; player: { playerId: string }; sessionToken: string }>;
  const code = createRoom.data!.room.roomCode;
  const hostId = createRoom.data!.player.playerId;
  const hostSess = createRoom.data!.sessionToken;

  const joinRoom = (await RoomManager.handleRequest({
    action: 'JOIN_ROOM',
    roomCode: code,
    displayName: 'RIVAL_B',
    avatarId: 'wolf',
  })) as ApiResponse<{ player: { playerId: string }; sessionToken: string }>;
  const p2Id = joinRoom.data!.player.playerId;
  const p2Sess = joinRoom.data!.sessionToken;

  await RoomManager.handleRequest({ action: 'SET_READY', roomCode: code, playerId: hostId, sessionToken: hostSess, isReady: true });
  await RoomManager.handleRequest({ action: 'SET_READY', roomCode: code, playerId: p2Id, sessionToken: p2Sess, isReady: true });
  await RoomManager.handleRequest({ action: 'START_GAME', roomCode: code, playerId: hostId, sessionToken: hostSess });

  // Attempt reward settlement BEFORE match completion -> rejected!
  const earlySettle = await EconomyManager.handleRequest({
    action: 'ECO_SETTLE_MATCH',
    roomCode: code,
    playerId: hostId,
    sessionToken: hostSess,
    accountId: acctA,
    accountToken: tokenA,
  });
  assert(earlySettle.success === false, 'Uncompleted match reward settlement rejected');

  // Mark match completed authoritatively with Host winning as Agent
  const { room: mRoom } = await RoomStorage.getRoom(code);
  mRoom!.status = 'MATCH_COMPLETED';
  mRoom!.currentMatch = {
    matchId: 'match_test_v06_001',
    roomId: mRoom!.roomId,
    status: 'MATCH_COMPLETED',
    currentRoundNumber: 3,
    totalRounds: 3,
    playerIds: [hostId, p2Id],
    cumulativeScores: { [hostId]: 3, [p2Id]: 0 },
    roundHistory: [
      {
        roundId: 'rnd_1',
        roundNumber: 1,
        imposterPlayerId: p2Id,
        secretWord: 'Compass',
        category: 'Objects',
        outcome: 'AGENTS_WIN',
        selectedPlayerId: p2Id,
        playerRoundPoints: { [hostId]: 1, [p2Id]: 0 },
        votingResult: {
          votingId: 'v1',
          roundId: 'rnd_1',
          totalEligiblePlayers: 2,
          totalVotesSubmitted: 1,
          abstentions: 0,
          voteCounts: {},
          highestVoteCount: 0,
          tiedPlayerIds: [],
          selectedPlayerId: p2Id,
          resultStatus: 'AGENTS_WIN',
          actualImposterId: p2Id,
          eliminatedPlayerId: p2Id,
        },
        scoringApplied: true,
        completedAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
    version: 1,
  };
  await RoomStorage.saveRoom(mRoom!, { expectedVersion: mRoom!.version });

  // Reject settlement with wrong room session token
  const badRoomAuth = await EconomyManager.handleRequest({
    action: 'ECO_SETTLE_MATCH',
    roomCode: code,
    playerId: hostId,
    sessionToken: 'sec_wrong',
    accountId: acctA,
    accountToken: tokenA,
  });
  assert(badRoomAuth.success === false && badRoomAuth.code === 'UNAUTHORIZED', 'Cross-room forged sessionToken rejected');

  // Settle match legitimately (+20 complete +50 win +30 catch +25 first daily = +125 coins!)
  const settle1 = (await EconomyManager.handleRequest({
    action: 'ECO_SETTLE_MATCH',
    roomCode: code,
    playerId: hostId,
    sessionToken: hostSess,
    accountId: acctA,
    accountToken: tokenA,
  })) as ApiResponse<RewardSettlementSummary>;
  assert(
    settle1.success === true && settle1.data!.coinsEarned === 125 && settle1.data!.ratingDelta > 0,
    `Match rewards calculated accurately (+125 coins, +${settle1.data?.ratingDelta} rating)`
  );

  // Duplicate & concurrent replay protection
  const dupResults = (await Promise.all([
    EconomyManager.handleRequest({ action: 'ECO_SETTLE_MATCH', roomCode: code, playerId: hostId, sessionToken: hostSess, accountId: acctA, accountToken: tokenA }),
    EconomyManager.handleRequest({ action: 'ECO_SETTLE_MATCH', roomCode: code, playerId: hostId, sessionToken: hostSess, accountId: acctA, accountToken: tokenA }),
  ])) as ApiResponse<RewardSettlementSummary>[];
  assert(
    dupResults.every((r) => r.success && r.data!.alreadySettled === true && r.data!.coinsEarned === 0),
    'Concurrent duplicate match reward submissions return alreadySettled (zero double-pay)'
  );

  // 5. Shop purchase, insufficient funds, duplicate buy & equip validation
  const unownedEquip = await EconomyManager.handleRequest({
    action: 'ECO_EQUIP_ITEM',
    accountId: acctA,
    accountToken: tokenA,
    itemId: 'avatar_panther',
  });
  assert(unownedEquip.success === false && unownedEquip.code === 'NOT_OWNED', 'Cannot equip unowned cosmetic');

  const buyTooExpensive = await EconomyManager.handleRequest({
    action: 'ECO_BUY_ITEM',
    accountId: acctA,
    accountToken: tokenA,
    itemId: 'avatar_panther', // 15 gems
  });
  assert(buyTooExpensive.success === false && buyTooExpensive.code === 'INSUFFICIENT_FUNDS', 'Insufficient gems rejected');

  const buyTitle = (await EconomyManager.handleRequest({
    action: 'ECO_BUY_ITEM',
    accountId: acctA,
    accountToken: tokenA,
    itemId: 'title_truth_seeker', // 120 coins
  })) as ApiResponse<{ profile: PublicPlayerProfile }>;
  assert(buyTitle.success === true && buyTitle.data!.profile.ownedItemIds.includes('title_truth_seeker'), 'Cosmetic purchased cleanly');

  const dupBuy = await EconomyManager.handleRequest({
    action: 'ECO_BUY_ITEM',
    accountId: acctA,
    accountToken: tokenA,
    itemId: 'title_truth_seeker',
  });
  assert(dupBuy.success === false && dupBuy.code === 'ALREADY_OWNED', 'Duplicate purchase rejected');

  const equipOk = (await EconomyManager.handleRequest({
    action: 'ECO_EQUIP_ITEM',
    accountId: acctA,
    accountToken: tokenA,
    itemId: 'title_truth_seeker',
  })) as ApiResponse<{ profile: PublicPlayerProfile }>;
  assert(equipOk.success === true && equipOk.data!.profile.equipped.titleId === 'title_truth_seeker', 'Owned cosmetic equipped');

  // 6. Missions & Achievements claiming + duplicate prevention
  const incompleteMission = await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_MISSION',
    accountId: acctA,
    accountToken: tokenA,
    missionId: 'daily_play_3',
  });
  assert(incompleteMission.success === false && incompleteMission.code === 'MISSION_INCOMPLETE', 'Incomplete mission claim blocked');

  const claimWinMission = (await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_MISSION',
    accountId: acctA,
    accountToken: tokenA,
    missionId: 'daily_win_1',
  })) as ApiResponse<{ profile: PublicPlayerProfile }>;
  assert(claimWinMission.success === true, 'Completed daily_win_1 mission claimed');

  const dupMission = await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_MISSION',
    accountId: acctA,
    accountToken: tokenA,
    missionId: 'daily_win_1',
  });
  assert(dupMission.success === false && dupMission.code === 'ALREADY_CLAIMED', 'Duplicate mission claim rejected');

  const claimAch = await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_ACHIEVEMENT',
    accountId: acctA,
    accountToken: tokenA,
    achievementId: 'first_mission',
  });
  assert(claimAch.success === true, 'Server-verified achievement claimed');

  const dupAch = await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_ACHIEVEMENT',
    accountId: acctA,
    accountToken: tokenA,
    achievementId: 'first_mission',
  });
  assert(dupAch.success === false && dupAch.code === 'ALREADY_CLAIMED', 'Duplicate achievement claim rejected');

  // 7. Season 1 free track
  const lockedTier = await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_SEASON_TIER',
    accountId: acctA,
    accountToken: tokenA,
    tier: 10,
  });
  assert(lockedTier.success === false && lockedTier.code === 'TIER_LOCKED', 'Locked season tier rejected');

  const tier1 = await EconomyManager.handleRequest({
    action: 'ECO_CLAIM_SEASON_TIER',
    accountId: acctA,
    accountToken: tokenA,
    tier: 1,
  });
  assert(tier1.success === true, 'Unlocked Season 1 Tier 1 free reward claimed');

  // 8. Global Leaderboard ranks by Competitive Rating (NOT coins!)
  const lb = (await EconomyManager.handleRequest({
    action: 'ECO_GET_LEADERBOARD',
    period: 'global',
  })) as ApiResponse<{ entries: LeaderboardEntry[] }>;
  assert(
    lb.success === true && lb.data!.entries.length >= 1 && lb.data!.entries[0].rating > 1000,
    'Global leaderboard reflects verified Competitive Rating'
  );

  // Clean up temp test files
  if (fs.existsSync(TMP_ROOM_FILE)) fs.rmSync(TMP_ROOM_FILE, { force: true });
  if (fs.existsSync(TMP_ECO_FILE)) fs.rmSync(TMP_ECO_FILE, { force: true });

  console.log('\n================================================================');
  console.log(` V0.6.0 ECONOMY SUITE SUMMARY: ${passed}/${passed + failed} TESTS PASSED`);
  console.log('================================================================\n');
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal v0.6 economy test error:', err);
  process.exit(1);
});
