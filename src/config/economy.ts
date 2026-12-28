import {
  AchievementDefinition,
  CosmeticItem,
  MissionDefinition,
  RankTier,
  SeasonTierDefinition,
} from '../types/economy';

/**
 * Central Economy & Competitive System Configuration (v0.6.0)
 *
 * Single source of truth for rewards, pricing, XP curve, ranks, cosmetics,
 * missions, achievements, and Season 1 free track.
 *
 * Monetization Guardrails:
 * - Real-money payments: DISABLED
 * - Rewarded ads: DISABLED
 * - Loot boxes / gambling: DISABLED
 * - Pay-to-win stats: NONE (100% cosmetic progression)
 */
export const ECONOMY_CONFIG = {
  starterCoins: 120,
  starterGems: 5,
  matchRewards: {
    completeCoins: 20,
    winCoins: 50,
    correctImposterCoins: 30,
    firstDailyCoins: 25,
    completeXp: 40,
    winXp: 60,
    correctImposterXp: 35,
    firstDailyXp: 25,
    dailyRewardedMatchCap: 20,
  },
  rating: {
    initial: 1000,
    floor: 100,
    winBase: 25,
    streakBonusPerWin: 3,
    maxStreakBonus: 12,
    imposterCatchBonus: 10,
    imposterWinBonus: 5,
    lossDelta: -10,
  },
  levelRewards: {
    coinsPerLevel: 60,
    gemsEveryFiveLevels: 10,
    gemsPerLevel: 2,
  },
  monetization: {
    realMoneyPurchasesEnabled: false,
    rewardedAdsEnabled: false,
    lootBoxesEnabled: false,
    premiumSeasonTrackEnabled: false,
  },
  currentSeason: {
    id: 'season_1',
    name: 'Season 1: Ivory Cipher',
    theme: 'Diplomatic Espionage & Deduction',
    startDate: '2026-12-01',
    endDate: '2027-03-01',
  },
} as const;

export const XP_FOR_LEVEL = (level: number): number => Math.max(100, level * 120);

export const RANK_TIERS: RankTier[] = [
  { id: 'recruit', label: 'Recruit', minRating: 0, color: '#64748B', badgeIcon: '🛡️' },
  { id: 'operative', label: 'Operative', minRating: 1050, color: '#0E6F56', badgeIcon: '🕵️' },
  { id: 'agent', label: 'Agent', minRating: 1150, color: '#0369A1', badgeIcon: '🎯' },
  { id: 'detective', label: 'Detective', minRating: 1300, color: '#B47412', badgeIcon: '🔎' },
  { id: 'shadow', label: 'Shadow', minRating: 1500, color: '#7C3AED', badgeIcon: '🕶️' },
  { id: 'director', label: 'Director', minRating: 1750, color: '#C0362C', badgeIcon: '👑' },
];

export function resolveRankTier(rating: number): RankTier {
  let matched = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (rating >= tier.minRating) matched = tier;
  }
  return matched;
}

/**
 * Equippable Cosmetic Catalog — EVERY item renders visibly inside Profile,
 * Shop preview, and Leaderboard UI (zero unrendered fake skins).
 */
export const COSMETIC_CATALOG: CosmeticItem[] = [
  // Avatars
  {
    id: 'avatar_falcon',
    name: 'Agent Falcon',
    category: 'avatar',
    description: 'Standard-issue sharp-eyed operative badge.',
    price: 0,
    currency: 'coins',
    rarity: 'common',
    previewValue: '🦅',
    freeDefault: true,
  },
  {
    id: 'avatar_fox',
    name: 'Crimson Fox',
    category: 'avatar',
    description: 'Master of misdirection and clever alibis.',
    price: 150,
    currency: 'coins',
    rarity: 'rare',
    previewValue: '🦊',
  },
  {
    id: 'avatar_owl',
    name: 'Night Owl',
    category: 'avatar',
    description: 'Spots every subtle lie during discussion.',
    price: 220,
    currency: 'coins',
    rarity: 'rare',
    previewValue: '🦉',
  },
  {
    id: 'avatar_panther',
    name: 'Velvet Panther',
    category: 'avatar',
    description: 'Silent infiltrator of the Ivory Directorate.',
    price: 15,
    currency: 'gems',
    rarity: 'epic',
    previewValue: '🐆',
  },

  // Profile Frames
  {
    id: 'frame_classic',
    name: 'Ivory Hairline',
    category: 'frame',
    description: 'Clean default diplomatic dossier border.',
    price: 0,
    currency: 'coins',
    rarity: 'common',
    previewValue: 'ring-1 ring-[#CCC0AA]',
    freeDefault: true,
  },
  {
    id: 'frame_emerald',
    name: 'Emerald Seal',
    category: 'frame',
    description: 'Deep spy emerald double border.',
    price: 180,
    currency: 'coins',
    rarity: 'rare',
    previewValue: 'ring-2 ring-[#0E6F56]',
  },
  {
    id: 'frame_brass',
    name: 'Brass Commendation',
    category: 'frame',
    description: 'Warm gold-brass crest frame for top agents.',
    price: 320,
    currency: 'coins',
    rarity: 'epic',
    previewValue: 'ring-2 ring-[#B47412]',
  },
  {
    id: 'frame_crimson',
    name: 'Wax Crimson',
    category: 'frame',
    description: 'High-clearance red seal frame.',
    price: 12,
    currency: 'gems',
    rarity: 'legendary',
    previewValue: 'ring-2 ring-[#C0362C]',
  },

  // Player Titles
  {
    id: 'title_rookie',
    name: 'Field Rookie',
    category: 'title',
    description: 'Default title for newly recruited agents.',
    price: 0,
    currency: 'coins',
    rarity: 'common',
    previewValue: 'Field Rookie',
    freeDefault: true,
  },
  {
    id: 'title_truth_seeker',
    name: 'Truth Seeker',
    category: 'title',
    description: 'Awarded for sharp questioning and steady nerves.',
    price: 120,
    currency: 'coins',
    rarity: 'common',
    previewValue: 'Truth Seeker',
  },
  {
    id: 'title_mastermind',
    name: 'Cipher Mastermind',
    category: 'title',
    description: 'Always three steps ahead of the table.',
    price: 280,
    currency: 'coins',
    rarity: 'epic',
    previewValue: 'Cipher Mastermind',
  },
  {
    id: 'title_season1_pioneer',
    name: 'Season 1 Pioneer',
    category: 'title',
    description: 'Exclusive Season 1 free track title.',
    price: 0,
    currency: 'coins',
    rarity: 'legendary',
    previewValue: 'Season 1 Pioneer',
    seasonalOnly: true,
  },

  // Nameplate Styles
  {
    id: 'plate_ink',
    name: 'Clean Ink',
    category: 'nameplate',
    description: 'Timeless charcoal ink typography.',
    price: 0,
    currency: 'coins',
    rarity: 'common',
    previewValue: 'text-agency-text',
    freeDefault: true,
  },
  {
    id: 'plate_emerald',
    name: 'Emerald Foil',
    category: 'nameplate',
    description: 'Signature emerald display nameplate.',
    price: 140,
    currency: 'coins',
    rarity: 'rare',
    previewValue: 'text-[#0E6F56] font-black',
  },
  {
    id: 'plate_gold',
    name: 'Brass Plate',
    category: 'nameplate',
    description: 'Distinguished brass gold lettering.',
    price: 260,
    currency: 'coins',
    rarity: 'epic',
    previewValue: 'text-[#B47412] font-black',
  },

  // Lobby Themes
  {
    id: 'theme_ivory',
    name: 'Classic Ivory',
    category: 'theme',
    description: 'Default warm-ivory diplomatic dossier.',
    price: 0,
    currency: 'coins',
    rarity: 'common',
    previewValue: 'light',
    freeDefault: true,
  },
  {
    id: 'theme_midnight',
    name: 'Midnight Dossier',
    category: 'theme',
    description: 'Refined dark spy room aesthetic.',
    price: 200,
    currency: 'coins',
    rarity: 'rare',
    previewValue: 'dark',
  },
];

export const DEFAULT_OWNED_ITEMS = COSMETIC_CATALOG.filter((i) => i.freeDefault).map((i) => i.id);

export const DAILY_MISSIONS: MissionDefinition[] = [
  {
    id: 'daily_play_3',
    period: 'daily',
    title: 'Field Routine',
    description: 'Complete 3 valid matches today.',
    metric: 'matches',
    target: 3,
    rewardCoins: 45,
    rewardGems: 0,
    rewardXp: 60,
  },
  {
    id: 'daily_win_1',
    period: 'daily',
    title: 'First Takedown',
    description: 'Win 1 match today.',
    metric: 'wins',
    target: 1,
    rewardCoins: 50,
    rewardGems: 1,
    rewardXp: 70,
  },
  {
    id: 'daily_catch_1',
    period: 'daily',
    title: 'Sharp Instinct',
    description: 'Correctly catch the Imposter once.',
    metric: 'imposterCaught',
    target: 1,
    rewardCoins: 40,
    rewardGems: 0,
    rewardXp: 50,
  },
  {
    id: 'daily_duel_1',
    period: 'daily',
    title: 'Two-Player Stand-off',
    description: 'Finish 1 Duel Mode match today.',
    metric: 'duelMatches',
    target: 1,
    rewardCoins: 35,
    rewardGems: 0,
    rewardXp: 45,
  },
];

export const WEEKLY_MISSIONS: MissionDefinition[] = [
  {
    id: 'weekly_play_15',
    period: 'weekly',
    title: 'Dedicated Operative',
    description: 'Complete 15 valid matches this week.',
    metric: 'matches',
    target: 15,
    rewardCoins: 220,
    rewardGems: 5,
    rewardXp: 300,
  },
  {
    id: 'weekly_win_5',
    period: 'weekly',
    title: 'Winning Streak',
    description: 'Win 5 matches this week.',
    metric: 'wins',
    target: 5,
    rewardCoins: 200,
    rewardGems: 4,
    rewardXp: 260,
  },
  {
    id: 'weekly_imposter_2',
    period: 'weekly',
    title: 'Double Agent',
    description: 'Win 2 rounds as the Imposter this week.',
    metric: 'imposterWins',
    target: 2,
    rewardCoins: 180,
    rewardGems: 3,
    rewardXp: 220,
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_mission',
    title: 'First Mission',
    description: 'Complete your very first verified match.',
    metric: 'totalMatches',
    target: 1,
    rewardCoins: 50,
    rewardGems: 2,
    rewardXp: 60,
  },
  {
    id: 'first_victory',
    title: 'First Victory',
    description: 'Win your first match.',
    metric: 'wins',
    target: 1,
    rewardCoins: 60,
    rewardGems: 2,
    rewardXp: 80,
  },
  {
    id: 'sharp_detective',
    title: 'Sharp Detective',
    description: 'Catch the Imposter 3 times.',
    metric: 'imposterCaught',
    target: 3,
    rewardCoins: 120,
    rewardGems: 3,
    rewardXp: 150,
  },
  {
    id: 'master_imposter',
    title: 'Master Imposter',
    description: 'Win 3 rounds as the Imposter.',
    metric: 'imposterWins',
    target: 3,
    rewardCoins: 150,
    rewardGems: 4,
    rewardXp: 180,
  },
  {
    id: 'team_player',
    title: 'Team Player',
    description: 'Win 5 rounds as a loyal Secret Agent.',
    metric: 'agentWins',
    target: 5,
    rewardCoins: 140,
    rewardGems: 3,
    rewardXp: 160,
  },
  {
    id: 'ten_wins',
    title: '10 Wins',
    description: 'Secure 10 verified match victories.',
    metric: 'wins',
    target: 10,
    rewardCoins: 250,
    rewardGems: 8,
    rewardXp: 300,
    rewardTitleId: 'title_truth_seeker',
  },
  {
    id: 'fifty_matches',
    title: 'Veteran Agent',
    description: 'Complete 50 verified matches.',
    metric: 'totalMatches',
    target: 50,
    rewardCoins: 500,
    rewardGems: 15,
    rewardXp: 600,
  },
  {
    id: 'level_five',
    title: 'Rising Star',
    description: 'Reach Player Level 5.',
    metric: 'level',
    target: 5,
    rewardCoins: 200,
    rewardGems: 5,
    rewardXp: 150,
  },
];

export const SEASON_1_TRACK: SeasonTierDefinition[] = [
  { tier: 1, requiredXp: 50, rewardCoins: 40, rewardGems: 0, label: '40 Coins' },
  { tier: 2, requiredXp: 150, rewardCoins: 60, rewardGems: 1, label: '60 Coins + 1 Gem' },
  { tier: 3, requiredXp: 300, rewardCoins: 80, rewardGems: 0, label: '80 Coins' },
  { tier: 4, requiredXp: 500, rewardCoins: 100, rewardGems: 2, label: '100 Coins + 2 Gems' },
  { tier: 5, requiredXp: 750, rewardCoins: 120, rewardGems: 0, rewardItemId: 'title_season1_pioneer', label: 'Season 1 Pioneer Title' },
  { tier: 6, requiredXp: 1050, rewardCoins: 150, rewardGems: 2, label: '150 Coins + 2 Gems' },
  { tier: 7, requiredXp: 1400, rewardCoins: 180, rewardGems: 0, label: '180 Coins' },
  { tier: 8, requiredXp: 1800, rewardCoins: 220, rewardGems: 3, label: '220 Coins + 3 Gems' },
  { tier: 9, requiredXp: 2300, rewardCoins: 260, rewardGems: 4, label: '260 Coins + 4 Gems' },
  { tier: 10, requiredXp: 2900, rewardCoins: 400, rewardGems: 10, rewardItemId: 'frame_brass', label: 'Brass Frame + 400 Coins' },
];
