import {
  LeaderboardEntry,
  LeaderboardPeriod,
  PublicPlayerProfile,
  RewardSettlementSummary,
} from '../types/economy';
import { ApiResponse } from '../types/game';

const API_ENDPOINT =
  (import.meta.env?.VITE_API_ENDPOINT as string | undefined)?.trim() ||
  '/.netlify/functions/game';

const ACCOUNT_STORAGE_KEY = 'secret_agent_account';

export interface StoredAccountAuth {
  accountId: string;
  accountToken: string;
  recoveryCode?: string; // Shown to user once so they can back it up; never sent automatically
}

let inMemoryAuth: StoredAccountAuth | null = null;

async function postEco<T>(payload: Record<string, unknown>): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as ApiResponse<T>;
  } catch {
    return {
      success: false,
      error: 'Unable to reach economy server. Check your connection.',
      code: 'NETWORK_ERROR',
    };
  }
}

export class EconomyApiService {
  static getStoredAuth(): StoredAccountAuth | null {
    if (inMemoryAuth) return inMemoryAuth;
    try {
      const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredAccountAuth;
      if (parsed?.accountId && parsed?.accountToken) {
        inMemoryAuth = parsed;
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  }

  static saveAuth(auth: StoredAccountAuth): void {
    inMemoryAuth = auth;
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(auth));
    } catch {
      // ignore storage errors
    }
  }

  static clearRecoveryCodeLocally(): void {
    const curr = this.getStoredAuth();
    if (!curr) return;
    const next: StoredAccountAuth = {
      accountId: curr.accountId,
      accountToken: curr.accountToken,
    };
    this.saveAuth(next);
  }

  static async createGuest(
    displayName: string
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile; accountToken: string; recoveryCode: string }>> {
    const res = await postEco<{
      profile: PublicPlayerProfile;
      accountToken: string;
      recoveryCode: string;
    }>({ action: 'ECO_CREATE_GUEST', displayName });
    if (res.success && res.data) {
      this.saveAuth({
        accountId: res.data.profile.accountId,
        accountToken: res.data.accountToken,
        recoveryCode: res.data.recoveryCode,
      });
    }
    return res;
  }

  static async ensureProfile(
    fallbackName = 'Agent'
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (auth) {
      const res = await postEco<{ profile: PublicPlayerProfile }>({
        action: 'ECO_GET_PROFILE',
        accountId: auth.accountId,
        accountToken: auth.accountToken,
      });
      if (res.success) return res;
      if (res.code !== 'UNAUTHORIZED') return res;
    }
    const created = await this.createGuest(fallbackName);
    if (!created.success || !created.data) {
      return { success: false, error: created.error || 'Could not initialize profile.', code: created.code };
    }
    return { success: true, data: { profile: created.data.profile } };
  }

  static async updateName(displayName: string): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Sign in or create a profile first.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_UPDATE_NAME', accountId: auth.accountId, accountToken: auth.accountToken, displayName });
  }

  static async recoverAccount(
    recoveryCode: string
  ): Promise<ApiResponse<{ profile: PublicPlayerProfile; accountToken: string }>> {
    const res = await postEco<{ profile: PublicPlayerProfile; accountToken: string }>({
      action: 'ECO_RECOVER_ACCOUNT',
      recoveryCode,
    });
    if (res.success && res.data) {
      this.saveAuth({
        accountId: res.data.profile.accountId,
        accountToken: res.data.accountToken,
      });
    }
    return res;
  }

  static async settleMatch(
    roomCode: string,
    playerId: string,
    sessionToken: string
  ): Promise<ApiResponse<RewardSettlementSummary>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'No player profile linked.', code: 'UNAUTHORIZED' };
    return postEco({
      action: 'ECO_SETTLE_MATCH',
      roomCode,
      playerId,
      sessionToken,
      accountId: auth.accountId,
      accountToken: auth.accountToken,
    });
  }

  static async buyItem(itemId: string): Promise<ApiResponse<{ profile: PublicPlayerProfile; itemId: string }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Profile required.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_BUY_ITEM', accountId: auth.accountId, accountToken: auth.accountToken, itemId });
  }

  static async equipItem(itemId: string): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Profile required.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_EQUIP_ITEM', accountId: auth.accountId, accountToken: auth.accountToken, itemId });
  }

  static async claimMission(missionId: string): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Profile required.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_CLAIM_MISSION', accountId: auth.accountId, accountToken: auth.accountToken, missionId });
  }

  static async claimAchievement(achievementId: string): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Profile required.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_CLAIM_ACHIEVEMENT', accountId: auth.accountId, accountToken: auth.accountToken, achievementId });
  }

  static async claimSeasonTier(tier: number): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Profile required.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_CLAIM_SEASON_TIER', accountId: auth.accountId, accountToken: auth.accountToken, tier });
  }

  static async addFriend(friendCode: string): Promise<ApiResponse<{ profile: PublicPlayerProfile }>> {
    const auth = this.getStoredAuth();
    if (!auth) return { success: false, error: 'Profile required.', code: 'UNAUTHORIZED' };
    return postEco({ action: 'ECO_ADD_FRIEND', accountId: auth.accountId, accountToken: auth.accountToken, friendCode });
  }

  static async getLeaderboard(
    period: LeaderboardPeriod
  ): Promise<ApiResponse<{ period: LeaderboardPeriod; entries: LeaderboardEntry[] }>> {
    const auth = this.getStoredAuth();
    return postEco({
      action: 'ECO_GET_LEADERBOARD',
      period,
      accountId: auth?.accountId,
      accountToken: auth?.accountToken,
    });
  }
}
