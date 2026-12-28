export type CurrencyType = 'coins' | 'gems';

export type CosmeticCategory =
  | 'avatar'
  | 'frame'
  | 'title'
  | 'nameplate'
  | 'theme';

export type RankTierId =
  | 'recruit'
  | 'operative'
  | 'agent'
  | 'detective'
  | 'shadow'
  | 'director';

export interface RankTier {
  id: RankTierId;
  label: string;
  minRating: number;
  color: string;
  badgeIcon: string;
}

export interface CosmeticItem {
  id: string;
  name: string;
  category: CosmeticCategory;
  description: string;
  price: number;
  currency: CurrencyType;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  previewValue: string; // emoji, CSS token, title text, etc.
  freeDefault?: boolean;
  seasonalOnly?: boolean;
}

export interface EquippedCosmetics {
  avatarId: string;
  frameId: string;
  titleId: string;
  nameplateId: string;
  themeId: string;
}

export interface TransactionRecord {
  id: string;
  type:
    | 'MATCH_REWARD'
    | 'FIRST_DAILY'
    | 'MISSION_CLAIM'
    | 'ACHIEVEMENT_CLAIM'
    | 'LEVEL_UP'
    | 'SEASON_CLAIM'
    | 'SHOP_PURCHASE'
    | 'STARTER_GRANT';
  currency: CurrencyType;
  amount: number; // positive credit, negative debit
  balanceAfter: number;
  label: string;
  refId: string; // idempotency reference
  createdAt: string;
}

export interface MissionDefinition {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  description: string;
  metric: 'matches' | 'wins' | 'imposterCaught' | 'imposterWins' | 'duelMatches';
  target: number;
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
}

export interface MissionState {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  metric:
    | 'totalMatches'
    | 'wins'
    | 'agentWins'
    | 'imposterWins'
    | 'imposterCaught'
    | 'level'
    | 'bestStreak';
  target: number;
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
  rewardTitleId?: string;
}

export interface SeasonTierDefinition {
  tier: number;
  requiredXp: number;
  rewardCoins: number;
  rewardGems: number;
  rewardItemId?: string;
  label: string;
}

export interface PlayerStats {
  totalMatches: number;
  wins: number;
  losses: number;
  agentWins: number;
  imposterWins: number;
  imposterCaught: number;
  duelMatches: number;
  currentStreak: number;
  bestStreak: number;
  totalCoinsEarned: number;
  totalGemsEarned: number;
  rating: number;
}

export interface InternalPlayerProfile {
  accountId: string;
  friendCode: string; // short shareable code for Friends Leaderboard
  tokenHash: string; // SHA-256 of secret accountToken
  recoveryCodeHash: string; // SHA-256 of human-readable recovery code
  displayName: string;
  level: number;
  xp: number;
  seasonXp: number;
  seasonId: string;
  coins: number;
  gems: number;
  stats: PlayerStats;
  ownedItemIds: string[];
  equipped: EquippedCosmetics;
  friendCodes: string[];
  claimedMatchIds: string[];
  dailyKey: string;
  dailyMatchesRewarded: number;
  dailyFirstMatchClaimed: boolean;
  dailyMissions: Record<string, MissionState>;
  weeklyKey: string;
  weeklyMissions: Record<string, MissionState>;
  claimedAchievementIds: string[];
  claimedSeasonTiers: number[];
  transactions: TransactionRecord[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface PublicPlayerProfile {
  accountId: string;
  friendCode: string;
  displayName: string;
  level: number;
  xp: number;
  xpForNextLevel: number;
  seasonXp: number;
  seasonId: string;
  coins: number;
  gems: number;
  rank: RankTier;
  stats: PlayerStats;
  ownedItemIds: string[];
  equipped: EquippedCosmetics;
  friendCodes: string[];
  dailyKey: string;
  dailyMatchesRewarded: number;
  dailyFirstMatchClaimed: boolean;
  dailyMissions: Record<string, MissionState>;
  weeklyKey: string;
  weeklyMissions: Record<string, MissionState>;
  claimedAchievementIds: string[];
  claimedSeasonTiers: number[];
  transactions: TransactionRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface LeaderboardEntry {
  accountId: string;
  friendCode: string;
  displayName: string;
  avatarId: string;
  frameId: string;
  titleId: string;
  level: number;
  wins: number;
  xp: number;
  rating: number;
  rank: RankTier;
  position: number;
  periodScore: number;
  bestStreak: number;
}

export type LeaderboardPeriod = 'global' | 'weekly' | 'monthly' | 'season' | 'friends';

export interface RewardSettlementSummary {
  alreadySettled: boolean;
  matchId: string;
  coinsEarned: number;
  gemsEarned: number;
  xpEarned: number;
  ratingDelta: number;
  didWin: boolean;
  firstDailyBonus: boolean;
  leveledUp: boolean;
  newLevel: number;
  cappedByDailyLimit: boolean;
  breakdown: Array<{ label: string; coins?: number; gems?: number; xp?: number }>;
  profile: PublicPlayerProfile;
}
