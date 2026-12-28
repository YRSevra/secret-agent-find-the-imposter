import crypto from 'crypto';
import {
  ACHIEVEMENTS,
  COSMETIC_CATALOG,
  DAILY_MISSIONS,
  DEFAULT_OWNED_ITEMS,
  ECONOMY_CONFIG,
  resolveRankTier,
  SEASON_1_TRACK,
  WEEKLY_MISSIONS,
  XP_FOR_LEVEL,
} from '../config/economy';
import {
  CurrencyType,
  InternalPlayerProfile,
  LeaderboardEntry,
  LeaderboardPeriod,
  PublicPlayerProfile,
  RewardSettlementSummary,
  TransactionRecord,
} from '../types/economy';
import { ApiResponse } from '../types/game';
import { EconomyStorage } from './economyStorage';
import { sanitizeDisplayName, tokensMatch } from './security';
import { RoomStorage } from './storage';

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val, 'utf8').digest('hex');
}

function getUtcDailyKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function getUtcWeeklyKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getUtcMonthlyKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

function generateRecoveryCode(): string {
  const chars = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) out += chars[bytes[i] % chars.length];
  return `SA-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

function generateFriendCode(): string {
  const chars = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function initMissionMap(period: 'daily' | 'weekly') {
  const defs = period === 'daily' ? DAILY_MISSIONS : WEEKLY_MISSIONS;
  const map: Record<string, { id: string; progress: number; claimed: boolean }> = {};
  for (const d of defs) map[d.id] = { id: d.id, progress: 0, claimed: false };
  return map;
}

function ensurePeriodsCurrent(profile: InternalPlayerProfile): void {
  const daily = getUtcDailyKey();
  if (profile.dailyKey !== daily) {
    profile.dailyKey = daily;
    profile.dailyMatchesRewarded = 0;
    profile.dailyFirstMatchClaimed = false;
    profile.dailyMissions = initMissionMap('daily');
  }
  const weekly = getUtcWeeklyKey();
  if (profile.weeklyKey !== weekly) {
    profile.weeklyKey = weekly;
    profile.weeklyMissions = initMissionMap('weekly');
  }
  if (profile.seasonId !== ECONOMY_CONFIG.currentSeason.id) {
    profile.seasonId = ECONOMY_CONFIG.currentSeason.id;
    profile.seasonXp = 0;
    profile.claimedSeasonTiers = [];
  }
}

function appendTx(
  profile: InternalPlayerProfile,
  type: TransactionRecord['type'],
  currency: CurrencyType,
  amount: number,
  label: string,
  refId: string
): void {
  const balanceAfter = currency === 'coins' ? profile.coins : profile.gems;
  profile.transactions.unshift({
    id: `tx_${crypto.randomBytes(6).toString('hex')}`,
    type,
    currency,
    amount,
    balanceAfter,
    label,
    refId,
    createdAt: new Date().toISOString(),
  });
  if (profile.transactions.length > 50) {
    profile.transactions.length = 50;
  }
}

function creditXp(profile: InternalPlayerProfile, amount: number): { leveledUp: boolean; coinsBonus: number; gemsBonus: number } {
  if (amount <= 0) return { leveledUp: false, coinsBonus: 0, gemsBonus: 0 };
  profile.xp += amount;
  profile.seasonXp += amount;
  let leveledUp = false;
  let coinsBonus = 0;
  let gemsBonus = 0;

  while (profile.xp >= XP_FOR_LEVEL(profile.level)) {
    profile.xp -= XP_FOR_LEVEL(profile.level);
    profile.level += 1;
    leveledUp = true;
    const c = ECONOMY_CONFIG.levelRewards.coinsPerLevel;
    const g =
      profile.level % 5 === 0
        ? ECONOMY_CONFIG.levelRewards.gemsEveryFiveLevels
        : ECONOMY_CONFIG.levelRewards.gemsPerLevel;
    profile.coins += c;
    profile.gems += g;
    profile.stats.totalCoinsEarned += c;
    profile.stats.totalGemsEarned += g;
    coinsBonus += c;
    gemsBonus += g;
    appendTx(profile, 'LEVEL_UP', 'coins', c, `Level ${profile.level} Reward`, `lvl_${profile.level}_c`);
    appendTx(profile, 'LEVEL_UP', 'gems', g, `Level ${profile.level} Gem Bonus`, `lvl_${profile.level}_g`);
  }

  return { leveledUp, coinsBonus, gemsBonus };
}

export function sanitizeProfileForPublic(p: InternalPlayerProfile): PublicPlayerProfile {
  return {
    accountId: p.accountId,
    friendCode: p.friendCode,
    displayName: p.displayName,
    level: p.level,
    xp: p.xp,
    xpForNextLevel: XP_FOR_LEVEL(p.level),
    seasonXp: p.seasonXp,
    seasonId: p.seasonId,
    coins: p.coins,
    gems: p.gems,
    rank: resolveRankTier(p.stats.rating),
    stats: { ...p.stats },
    ownedItemIds: [...p.ownedItemIds],
    equipped: { ...p.equipped },
    friendCodes: [...p.friendCodes],
    dailyKey: p.dailyKey,
    dailyMatchesRewarded: p.dailyMatchesRewarded,
    dailyFirstMatchClaimed: p.dailyFirstMatchClaimed,
    dailyMissions: structuredClone(p.dailyMissions),
    weeklyKey: p.weeklyKey,
    weeklyMissions: structuredClone(p.weeklyMissions),
    claimedAchievementIds: [...p.claimedAchievementIds],
    claimedSeasonTiers: [...p.claimedSeasonTiers],
    transactions: p.transactions.slice(0, 25),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

async function syncLeaderboard(profile: InternalPlayerProfile, periodDelta = 0): Promise<void> {
  const weeklyKey = getUtcWeeklyKey();
  const monthlyKey = getUtcMonthlyKey();
  const seasonId = ECONOMY_CONFIG.currentSeason.id;

  for (let i = 0; i < 3; i++) {
    const { doc, etag } = await EconomyStorage.getLeaderboard();
    if (doc.weeklyKey !== weeklyKey) {
      doc.weeklyKey = weeklyKey;
      doc.weeklyScores = {};
    }
    if (doc.monthlyKey !== monthlyKey) {
      doc.monthlyKey = monthlyKey;
      doc.monthlyScores = {};
    }
    if (doc.seasonId !== seasonId) {
      doc.seasonId = seasonId;
      doc.seasonScores = {};
    }

    const entry: LeaderboardEntry = {
      accountId: profile.accountId,
      friendCode: profile.friendCode,
      displayName: profile.displayName,
      avatarId: profile.equipped.avatarId,
      frameId: profile.equipped.frameId,
      titleId: profile.equipped.titleId,
      level: profile.level,
      wins: profile.stats.wins,
      xp: profile.xp,
      rating: profile.stats.rating,
      rank: resolveRankTier(profile.stats.rating),
      position: 0,
      periodScore: profile.stats.rating,
      bestStreak: profile.stats.bestStreak,
    };

    doc.entries[profile.accountId] = entry;
    if (periodDelta > 0) {
      doc.weeklyScores[profile.accountId] = (doc.weeklyScores[profile.accountId] ?? 0) + periodDelta;
      doc.monthlyScores[profile.accountId] = (doc.monthlyScores[profile.accountId] ?? 0) + periodDelta;
      doc.seasonScores[profile.accountId] = (doc.seasonScores[profile.accountId] ?? 0) + periodDelta;
    }

    const res = await EconomyStorage.saveLeaderboard(doc, doc.version, etag);
    if (res.success) return;
  }
}

async function authenticateAccount(
  accountId: unknown,
  accountToken: unknown
): Promise<{ profile: InternalPlayerProfile; etag?: string } | { error: ApiResponse<never> }> {
  if (typeof accountId !== 'string' || typeof accountToken !== 'string' || !accountId || !accountToken) {
    return { error: { success: false, error: 'Account authentication required.', code: 'UNAUTHORIZED' } };
  }
  const { profile, etag } = await EconomyStorage.getProfile(accountId.trim());
  if (!profile) {
    return { error: { success: false, error: 'Account not found.', code: 'UNAUTHORIZED' } };
  }
  if (!tokensMatch(profile.tokenHash, sha256(accountToken.trim()))) {
    return { error: { success: false, error: 'Invalid account credentials.', code: 'UNAUTHORIZED' } };
  }
  ensurePeriodsCurrent(profile);
  return { profile, etag };
}

export class EconomyManager {
  static async handleRequest(payload: Record<string, unknown>): Promise<ApiResponse<unknown>> {
    try {
      switch (payload.action) {
        case 'ECO_CREATE_GUEST':
          return await this.createGuest(payload);
        case 'ECO_GET_PROFILE':
          return await this.getProfile(payload);
        case 'ECO_UPDATE_NAME':
          return await this.updateName(payload);
        case 'ECO_RECOVER_ACCOUNT':
          return await this.recoverAccount(payload);
        case 'ECO_SETTLE_MATCH':
          return await this.settleMatchRewards(payload);
        case 'ECO_BUY_ITEM':
          return await this.buyItem(payload);
        case 'ECO_EQUIP_ITEM':
          return await this.equipItem(payload);
        case 'ECO_CLAIM_MISSION':
          return await this.claimMission(payload);
        case 'ECO_CLAIM_ACHIEVEMENT':
          return await this.claimAchievement(payload);
        case 'ECO_CLAIM_SEASON_TIER':
          return await this.claimSeasonTier(payload);
        case 'ECO_ADD_FRIEND':
          return await this.addFriend(payload);
        case 'ECO_GET_LEADERBOARD':
          return await this.getLeaderboard(payload);
        default:
          return { success: false, error: 'Unknown economy action.', code: 'INVALID_ACTION' };
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'STORAGE_UNAVAILABLE' || code === 'STORAGE_CONFIG_ERROR') {
        return {
          success: false,
          error: 'Economy storage is temporarily unavailable.',
          code,
        };
      }
      console.error('[EconomyManager] Unexpected error');
      return { success: false, error: 'Internal economy error.', code: 'SERVER_ERROR' };
    }
  }

  private static async createGuest(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile; accountToken: string; recoveryCode: string }>> {
    const nameCheck = sanitizeDisplayName(payload.displayName ?? 'Agent');
    const displayName = nameCheck.valid ? nameCheck.value : 'Agent';

    const accountId = `acct_${crypto.randomBytes(8).toString('hex')}`;
    const accountToken = `atok_${crypto.randomBytes(24).toString('hex')}`;
    const recoveryCode = generateRecoveryCode();
    const friendCode = generateFriendCode();
    const now = new Date().toISOString();

    const profile: InternalPlayerProfile = {
      accountId,
      friendCode,
      tokenHash: sha256(accountToken),
      recoveryCodeHash: sha256(recoveryCode),
      displayName,
      level: 1,
      xp: 0,
      seasonXp: 0,
      seasonId: ECONOMY_CONFIG.currentSeason.id,
      coins: ECONOMY_CONFIG.starterCoins,
      gems: ECONOMY_CONFIG.starterGems,
      stats: {
        totalMatches: 0,
        wins: 0,
        losses: 0,
        agentWins: 0,
        imposterWins: 0,
        imposterCaught: 0,
        duelMatches: 0,
        currentStreak: 0,
        bestStreak: 0,
        totalCoinsEarned: ECONOMY_CONFIG.starterCoins,
        totalGemsEarned: ECONOMY_CONFIG.starterGems,
        rating: ECONOMY_CONFIG.rating.initial,
      },
      ownedItemIds: [...DEFAULT_OWNED_ITEMS],
      equipped: {
        avatarId: 'avatar_falcon',
        frameId: 'frame_classic',
        titleId: 'title_rookie',
        nameplateId: 'plate_ink',
        themeId: 'theme_ivory',
      },
      friendCodes: [],
      claimedMatchIds: [],
      dailyKey: getUtcDailyKey(),
      dailyMatchesRewarded: 0,
      dailyFirstMatchClaimed: false,
      dailyMissions: initMissionMap('daily'),
      weeklyKey: getUtcWeeklyKey(),
      weeklyMissions: initMissionMap('weekly'),
      claimedAchievementIds: [],
      claimedSeasonTiers: [],
      transactions: [],
      createdAt: now,
      updatedAt: now,
      version: 0,
    };

    appendTx(profile, 'STARTER_GRANT', 'coins', ECONOMY_CONFIG.starterCoins, 'Welcome Bonus', 'starter_c');
    appendTx(profile, 'STARTER_GRANT', 'gems', ECONOMY_CONFIG.starterGems, 'Welcome Gem Bonus', 'starter_g');

    const saveRes = await EconomyStorage.saveProfile(profile, 0);
    if (!saveRes.success) {
      return { success: false, error: 'Could not create profile.', code: 'STORAGE_UNAVAILABLE' };
    }
    await EconomyStorage.setRecoveryIndex(profile.recoveryCodeHash, accountId);
    await EconomyStorage.setFriendIndex(friendCode, accountId);
    await syncLeaderboard(profile, 0);

    return {
      success: true,
      data: {
        profile: sanitizeProfileForPublic(profile),
        accountToken,
        recoveryCode,
      },
    };
  }

  private static async getProfile(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = await authenticateAccount(payload.accountId, payload.accountToken);
    if ('error' in auth) return auth.error;
    return { success: true, data: { profile: sanitizeProfileForPublic(auth.profile) } };
  }

  private static async updateName(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const check = sanitizeDisplayName(payload.displayName);
    if (!check.valid) return { success: false, error: check.error || 'Invalid name', code: 'INVALID_NAME' };

    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      auth.profile.displayName = check.value;
      const saved = await EconomyStorage.saveProfile(auth.profile, auth.profile.version, auth.etag);
      if (saved.success) {
        await syncLeaderboard(auth.profile, 0);
        return { success: true, data: { profile: sanitizeProfileForPublic(auth.profile) } };
      }
    }
    return { success: false, error: 'Concurrent update conflict.', code: 'CONFLICT' };
  }

  private static async recoverAccount(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile; accountToken: string }>> {
    if (typeof payload.recoveryCode !== 'string' || !payload.recoveryCode.trim()) {
      return { success: false, error: 'Recovery code required.', code: 'INVALID_CODE' };
    }
    const clean = payload.recoveryCode.trim().toUpperCase();
    const recHash = sha256(clean);
    const accountId = await EconomyStorage.getAccountIdByRecoveryHash(recHash);
    if (!accountId) {
      return { success: false, error: 'Invalid recovery code.', code: 'UNAUTHORIZED' };
    }

    const { profile, etag } = await EconomyStorage.getProfile(accountId);
    if (!profile || !tokensMatch(profile.recoveryCodeHash, recHash)) {
      return { success: false, error: 'Invalid recovery code.', code: 'UNAUTHORIZED' };
    }

    // Rotate secret token on recovery so old stolen device tokens stop working
    const freshToken = `atok_${crypto.randomBytes(24).toString('hex')}`;
    profile.tokenHash = sha256(freshToken);
    ensurePeriodsCurrent(profile);
    const saved = await EconomyStorage.saveProfile(profile, profile.version, etag);
    if (!saved.success) {
      return { success: false, error: 'Please retry account recovery.', code: 'CONFLICT' };
    }

    return {
      success: true,
      data: { profile: sanitizeProfileForPublic(profile), accountToken: freshToken },
    };
  }

  /**
   * Authoritative, idempotent match reward settlement.
   * Requires BOTH valid room membership sessionToken AND valid accountToken.
   * Computes EVERYTHING from server-side room.currentMatch.roundHistory.
   */
  private static async settleMatchRewards(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<RewardSettlementSummary>> {
    const roomCode = typeof payload.roomCode === 'string' ? payload.roomCode.trim().toUpperCase() : '';
    const playerId = typeof payload.playerId === 'string' ? payload.playerId.trim() : '';
    const sessionToken = typeof payload.sessionToken === 'string' ? payload.sessionToken.trim() : '';

    if (!roomCode || !playerId || !sessionToken) {
      return { success: false, error: 'Room credentials required for reward settlement.', code: 'UNAUTHORIZED' };
    }

    const { room } = await RoomStorage.getRoom(roomCode);
    if (!room || !room.currentMatch) {
      return { success: false, error: 'Completed match not found.', code: 'MATCH_NOT_FOUND' };
    }

    const roomPlayer = room.players.find((p) => p.playerId === playerId);
    if (!roomPlayer || !tokensMatch(roomPlayer.sessionToken, sessionToken)) {
      return { success: false, error: 'Unauthorized room credentials.', code: 'UNAUTHORIZED' };
    }

    const match = room.currentMatch;
    if (match.status !== 'MATCH_COMPLETED' || match.roundHistory.length === 0) {
      return { success: false, error: 'Rewards apply only to completed verified matches.', code: 'MATCH_NOT_COMPLETED' };
    }

    // Derive winner, role wins & catches strictly from authoritative match state
    const myScore = match.cumulativeScores[playerId] ?? 0;
    const maxScore = Math.max(...Object.values(match.cumulativeScores));
    const didWin = myScore === maxScore && maxScore > 0;

    let agentWinsDelta = 0;
    let imposterWinsDelta = 0;
    let caughtDelta = 0;
    for (const rnd of match.roundHistory) {
      if (!rnd.scoringApplied) continue;
      const wasImposter = rnd.imposterPlayerId === playerId;
      if (rnd.outcome === 'AGENTS_WIN' && !wasImposter) {
        agentWinsDelta += 1;
        caughtDelta += 1;
      } else if (rnd.outcome === 'IMPOSTER_WIN' && wasImposter) {
        imposterWinsDelta += 1;
      }
    }

    const matchId = match.matchId;

    for (let attempt = 0; attempt < 3; attempt++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;

      // Idempotency guard: never double-reward the same match!
      if (profile.claimedMatchIds.includes(matchId)) {
        return {
          success: true,
          data: {
            alreadySettled: true,
            matchId,
            coinsEarned: 0,
            gemsEarned: 0,
            xpEarned: 0,
            ratingDelta: 0,
            didWin,
            firstDailyBonus: false,
            leveledUp: false,
            newLevel: profile.level,
            cappedByDailyLimit: false,
            breakdown: [],
            profile: sanitizeProfileForPublic(profile),
          },
        };
      }

      profile.claimedMatchIds.push(matchId);
      if (profile.claimedMatchIds.length > 100) {
        profile.claimedMatchIds = profile.claimedMatchIds.slice(-100);
      }

      // Stats
      profile.stats.totalMatches += 1;
      if (room.gameMode === 'duel') profile.stats.duelMatches += 1;
      if (didWin) {
        profile.stats.wins += 1;
        profile.stats.currentStreak += 1;
        if (profile.stats.currentStreak > profile.stats.bestStreak) {
          profile.stats.bestStreak = profile.stats.currentStreak;
        }
      } else {
        profile.stats.losses += 1;
        profile.stats.currentStreak = 0;
      }
      profile.stats.agentWins += agentWinsDelta;
      profile.stats.imposterWins += imposterWinsDelta;
      profile.stats.imposterCaught += caughtDelta;

      // Competitive Rating delta (independent of coins!)
      let ratingDelta = 0;
      if (didWin) {
        const streakBonus = Math.min(
          ECONOMY_CONFIG.rating.maxStreakBonus,
          (profile.stats.currentStreak - 1) * ECONOMY_CONFIG.rating.streakBonusPerWin
        );
        ratingDelta =
          ECONOMY_CONFIG.rating.winBase +
          streakBonus +
          (caughtDelta > 0 ? ECONOMY_CONFIG.rating.imposterCatchBonus : 0) +
          (imposterWinsDelta > 0 ? ECONOMY_CONFIG.rating.imposterWinBonus : 0);
      } else {
        ratingDelta = ECONOMY_CONFIG.rating.lossDelta;
      }
      profile.stats.rating = Math.max(ECONOMY_CONFIG.rating.floor, profile.stats.rating + ratingDelta);

      // Currency & XP rewards (with daily farm cap!)
      const capped = profile.dailyMatchesRewarded >= ECONOMY_CONFIG.matchRewards.dailyRewardedMatchCap;
      let coinsEarned = 0;
      let xpEarned = 0;
      let firstDailyBonus = false;
      const breakdown: RewardSettlementSummary['breakdown'] = [];

      if (!capped) {
        profile.dailyMatchesRewarded += 1;
        coinsEarned += ECONOMY_CONFIG.matchRewards.completeCoins;
        xpEarned += ECONOMY_CONFIG.matchRewards.completeXp;
        breakdown.push({
          label: 'Completed Verified Match',
          coins: ECONOMY_CONFIG.matchRewards.completeCoins,
          xp: ECONOMY_CONFIG.matchRewards.completeXp,
        });

        if (didWin) {
          coinsEarned += ECONOMY_CONFIG.matchRewards.winCoins;
          xpEarned += ECONOMY_CONFIG.matchRewards.winXp;
          breakdown.push({
            label: 'Match Victory Bonus',
            coins: ECONOMY_CONFIG.matchRewards.winCoins,
            xp: ECONOMY_CONFIG.matchRewards.winXp,
          });
        }

        if (caughtDelta > 0) {
          coinsEarned += ECONOMY_CONFIG.matchRewards.correctImposterCoins;
          xpEarned += ECONOMY_CONFIG.matchRewards.correctImposterXp;
          breakdown.push({
            label: 'Imposter Identified Bonus',
            coins: ECONOMY_CONFIG.matchRewards.correctImposterCoins,
            xp: ECONOMY_CONFIG.matchRewards.correctImposterXp,
          });
        }

        if (!profile.dailyFirstMatchClaimed) {
          profile.dailyFirstMatchClaimed = true;
          firstDailyBonus = true;
          coinsEarned += ECONOMY_CONFIG.matchRewards.firstDailyCoins;
          xpEarned += ECONOMY_CONFIG.matchRewards.firstDailyXp;
          breakdown.push({
            label: 'First Daily Match',
            coins: ECONOMY_CONFIG.matchRewards.firstDailyCoins,
            xp: ECONOMY_CONFIG.matchRewards.firstDailyXp,
          });
        }
      }

      if (coinsEarned > 0) {
        profile.coins += coinsEarned;
        profile.stats.totalCoinsEarned += coinsEarned;
        appendTx(profile, 'MATCH_REWARD', 'coins', coinsEarned, `Match ${roomCode} Rewards`, matchId);
      }

      const xpRes = creditXp(profile, xpEarned);

      // Update Daily & Weekly mission progress server-side
      const bump = (map: typeof profile.dailyMissions, defs: typeof DAILY_MISSIONS) => {
        for (const def of defs) {
          const st = map[def.id] ?? { id: def.id, progress: 0, claimed: false };
          if (def.metric === 'matches') st.progress += 1;
          else if (def.metric === 'wins' && didWin) st.progress += 1;
          else if (def.metric === 'imposterCaught') st.progress += caughtDelta;
          else if (def.metric === 'imposterWins') st.progress += imposterWinsDelta;
          else if (def.metric === 'duelMatches' && room.gameMode === 'duel') st.progress += 1;
          st.progress = Math.min(def.target, st.progress);
          map[def.id] = st;
        }
      };
      bump(profile.dailyMissions, DAILY_MISSIONS);
      bump(profile.weeklyMissions, WEEKLY_MISSIONS);

      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        await syncLeaderboard(profile, Math.max(0, ratingDelta) + (didWin ? 10 : 3));
        return {
          success: true,
          data: {
            alreadySettled: false,
            matchId,
            coinsEarned,
            gemsEarned: xpRes.gemsBonus,
            xpEarned,
            ratingDelta,
            didWin,
            firstDailyBonus,
            leveledUp: xpRes.leveledUp,
            newLevel: profile.level,
            cappedByDailyLimit: capped,
            breakdown,
            profile: sanitizeProfileForPublic(profile),
          },
        };
      }
    }

    return { success: false, error: 'Please retry settling match rewards.', code: 'CONFLICT' };
  }

  private static async buyItem(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile; itemId: string }>> {
    const itemId = typeof payload.itemId === 'string' ? payload.itemId.trim() : '';
    const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
    if (!item || item.seasonalOnly) {
      return { success: false, error: 'Item not available in shop.', code: 'ITEM_NOT_FOUND' };
    }

    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;

      if (profile.ownedItemIds.includes(item.id)) {
        return { success: false, error: 'You already own this item.', code: 'ALREADY_OWNED' };
      }

      const bal = item.currency === 'coins' ? profile.coins : profile.gems;
      if (bal < item.price) {
        return {
          success: false,
          error: `Insufficient ${item.currency === 'coins' ? 'Agent Coins' : 'Agent Gems'}.`,
          code: 'INSUFFICIENT_FUNDS',
        };
      }

      if (item.currency === 'coins') profile.coins -= item.price;
      else profile.gems -= item.price;

      profile.ownedItemIds.push(item.id);
      appendTx(profile, 'SHOP_PURCHASE', item.currency, -item.price, `Purchased ${item.name}`, `buy_${item.id}`);

      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        return { success: true, data: { profile: sanitizeProfileForPublic(profile), itemId: item.id } };
      }
    }
    return { success: false, error: 'Concurrent purchase conflict.', code: 'CONFLICT' };
  }

  private static async equipItem(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const itemId = typeof payload.itemId === 'string' ? payload.itemId.trim() : '';
    const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
    if (!item) return { success: false, error: 'Cosmetic item not found.', code: 'ITEM_NOT_FOUND' };

    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;
      if (!profile.ownedItemIds.includes(item.id)) {
        return { success: false, error: 'You must unlock this item first.', code: 'NOT_OWNED' };
      }

      if (item.category === 'avatar') profile.equipped.avatarId = item.id;
      else if (item.category === 'frame') profile.equipped.frameId = item.id;
      else if (item.category === 'title') profile.equipped.titleId = item.id;
      else if (item.category === 'nameplate') profile.equipped.nameplateId = item.id;
      else if (item.category === 'theme') profile.equipped.themeId = item.id;

      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        await syncLeaderboard(profile, 0);
        return { success: true, data: { profile: sanitizeProfileForPublic(profile) } };
      }
    }
    return { success: false, error: 'Concurrent update conflict.', code: 'CONFLICT' };
  }

  private static async claimMission(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const missionId = typeof payload.missionId === 'string' ? payload.missionId.trim() : '';
    const def = [...DAILY_MISSIONS, ...WEEKLY_MISSIONS].find((m) => m.id === missionId);
    if (!def) return { success: false, error: 'Mission not found.', code: 'MISSION_NOT_FOUND' };

    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;
      const map = def.period === 'daily' ? profile.dailyMissions : profile.weeklyMissions;
      const st = map[def.id];
      if (!st || st.progress < def.target) {
        return { success: false, error: 'Mission not yet completed.', code: 'MISSION_INCOMPLETE' };
      }
      if (st.claimed) {
        return { success: false, error: 'Mission reward already claimed.', code: 'ALREADY_CLAIMED' };
      }

      st.claimed = true;
      const periodKey = def.period === 'daily' ? profile.dailyKey : profile.weeklyKey;
      if (def.rewardCoins > 0) {
        profile.coins += def.rewardCoins;
        profile.stats.totalCoinsEarned += def.rewardCoins;
        appendTx(profile, 'MISSION_CLAIM', 'coins', def.rewardCoins, `Mission: ${def.title}`, `${def.id}_${periodKey}_c`);
      }
      if (def.rewardGems > 0) {
        profile.gems += def.rewardGems;
        profile.stats.totalGemsEarned += def.rewardGems;
        appendTx(profile, 'MISSION_CLAIM', 'gems', def.rewardGems, `Mission: ${def.title}`, `${def.id}_${periodKey}_g`);
      }
      creditXp(profile, def.rewardXp);

      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        await syncLeaderboard(profile, 0);
        return { success: true, data: { profile: sanitizeProfileForPublic(profile) } };
      }
    }
    return { success: false, error: 'Concurrent claim conflict.', code: 'CONFLICT' };
  }

  private static async claimAchievement(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const achId = typeof payload.achievementId === 'string' ? payload.achievementId.trim() : '';
    const def = ACHIEVEMENTS.find((a) => a.id === achId);
    if (!def) return { success: false, error: 'Achievement not found.', code: 'ACHIEVEMENT_NOT_FOUND' };

    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;
      if (profile.claimedAchievementIds.includes(def.id)) {
        return { success: false, error: 'Achievement already claimed.', code: 'ALREADY_CLAIMED' };
      }

      const val =
        def.metric === 'level'
          ? profile.level
          : profile.stats[def.metric];
      if (val < def.target) {
        return { success: false, error: 'Achievement requirements not yet met.', code: 'ACHIEVEMENT_LOCKED' };
      }

      profile.claimedAchievementIds.push(def.id);
      if (def.rewardCoins > 0) {
        profile.coins += def.rewardCoins;
        profile.stats.totalCoinsEarned += def.rewardCoins;
        appendTx(profile, 'ACHIEVEMENT_CLAIM', 'coins', def.rewardCoins, `Achievement: ${def.title}`, `ach_${def.id}_c`);
      }
      if (def.rewardGems > 0) {
        profile.gems += def.rewardGems;
        profile.stats.totalGemsEarned += def.rewardGems;
        appendTx(profile, 'ACHIEVEMENT_CLAIM', 'gems', def.rewardGems, `Achievement: ${def.title}`, `ach_${def.id}_g`);
      }
      if (def.rewardTitleId && !profile.ownedItemIds.includes(def.rewardTitleId)) {
        profile.ownedItemIds.push(def.rewardTitleId);
      }
      creditXp(profile, def.rewardXp);

      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        await syncLeaderboard(profile, 0);
        return { success: true, data: { profile: sanitizeProfileForPublic(profile) } };
      }
    }
    return { success: false, error: 'Concurrent claim conflict.', code: 'CONFLICT' };
  }

  private static async claimSeasonTier(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const tierNum = Number(payload.tier);
    const def = SEASON_1_TRACK.find((t) => t.tier === tierNum);
    if (!def) return { success: false, error: 'Season tier not found.', code: 'TIER_NOT_FOUND' };

    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;
      if (profile.claimedSeasonTiers.includes(def.tier)) {
        return { success: false, error: 'Season tier already claimed.', code: 'ALREADY_CLAIMED' };
      }
      if (profile.seasonXp < def.requiredXp) {
        return { success: false, error: 'Not enough Season XP for this tier.', code: 'TIER_LOCKED' };
      }

      profile.claimedSeasonTiers.push(def.tier);
      if (def.rewardCoins > 0) {
        profile.coins += def.rewardCoins;
        profile.stats.totalCoinsEarned += def.rewardCoins;
        appendTx(profile, 'SEASON_CLAIM', 'coins', def.rewardCoins, `Season Tier ${def.tier}`, `s1_t${def.tier}_c`);
      }
      if (def.rewardGems > 0) {
        profile.gems += def.rewardGems;
        profile.stats.totalGemsEarned += def.rewardGems;
        appendTx(profile, 'SEASON_CLAIM', 'gems', def.rewardGems, `Season Tier ${def.tier}`, `s1_t${def.tier}_g`);
      }
      if (def.rewardItemId && !profile.ownedItemIds.includes(def.rewardItemId)) {
        profile.ownedItemIds.push(def.rewardItemId);
      }

      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        return { success: true, data: { profile: sanitizeProfileForPublic(profile) } };
      }
    }
    return { success: false, error: 'Concurrent claim conflict.', code: 'CONFLICT' };
  }

  private static async addFriend(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const code = typeof payload.friendCode === 'string' ? payload.friendCode.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      return { success: false, error: 'Friend code must be 6 characters.', code: 'INVALID_CODE' };
    }
    for (let i = 0; i < 3; i++) {
      const auth = await authenticateAccount(payload.accountId, payload.accountToken);
      if ('error' in auth) return auth.error;
      const profile = auth.profile;
      if (code === profile.friendCode) {
        return { success: false, error: 'Cannot add your own friend code.', code: 'INVALID_CODE' };
      }
      if (!profile.friendCodes.includes(code)) {
        if (profile.friendCodes.length >= 50) {
          return { success: false, error: 'Friends list limit (50) reached.', code: 'LIMIT_REACHED' };
        }
        profile.friendCodes.push(code);
      }
      const saved = await EconomyStorage.saveProfile(profile, profile.version, auth.etag);
      if (saved.success) {
        return { success: true, data: { profile: sanitizeProfileForPublic(profile) } };
      }
    }
    return { success: false, error: 'Concurrent update conflict.', code: 'CONFLICT' };
  }

  private static async getLeaderboard(
    payload: Record<string, unknown>
  ): Promise<ApiResponse<{ period: LeaderboardPeriod; entries: LeaderboardEntry[] }>> {
    const rawPeriod = typeof payload.period === 'string' ? payload.period : 'global';
    const period: LeaderboardPeriod =
      rawPeriod === 'weekly' || rawPeriod === 'monthly' || rawPeriod === 'season' || rawPeriod === 'friends'
        ? rawPeriod
        : 'global';

    const { doc } = await EconomyStorage.getLeaderboard();
    let list = Object.values(doc.entries);

    if (period === 'friends') {
      const friendSet = new Set<string>();
      if (payload.accountId && payload.accountToken) {
        const auth = await authenticateAccount(payload.accountId, payload.accountToken);
        if (!('error' in auth)) {
          friendSet.add(auth.profile.friendCode);
          for (const fc of auth.profile.friendCodes) friendSet.add(fc);
        }
      }
      list = list.filter((e) => friendSet.has(e.friendCode));
    }

    const mapped = list.map((e) => {
      let score = e.rating;
      if (period === 'weekly') score = doc.weeklyScores[e.accountId] ?? 0;
      else if (period === 'monthly') score = doc.monthlyScores[e.accountId] ?? 0;
      else if (period === 'season') score = doc.seasonScores[e.accountId] ?? 0;
      return { ...e, periodScore: score };
    });

    mapped.sort((a, b) => b.periodScore - a.periodScore || b.wins - a.wins || b.level - a.level);
    const ranked = mapped.slice(0, 50).map((e, idx) => ({ ...e, position: idx + 1 }));

    return { success: true, data: { period, entries: ranked } };
  }
}
