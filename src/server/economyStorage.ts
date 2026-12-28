import { getStore } from '@netlify/blobs';
import fs from 'fs';
import path from 'path';
import { InternalPlayerProfile, LeaderboardEntry } from '../types/economy';
import { isProductionEnvironment, StorageUnavailableError } from './storage';

const ECONOMY_STORE_NAME = 'secret-agent-economy';
const DEFAULT_LOCAL_FILE = path.resolve(process.cwd(), '.netlify/blobs-local/economy.json');

export interface LeaderboardIndexDoc {
  version: number;
  entries: Record<string, LeaderboardEntry>;
  weeklyKey: string;
  weeklyScores: Record<string, number>;
  monthlyKey: string;
  monthlyScores: Record<string, number>;
  seasonId: string;
  seasonScores: Record<string, number>;
}

interface LocalEconomyStoreShape {
  profiles: Record<string, { data: InternalPlayerProfile; version: number }>;
  recoveryIndex: Record<string, string>; // recoveryHash -> accountId
  friendIndex: Record<string, string>; // friendCode -> accountId
  leaderboard: LeaderboardIndexDoc | null;
}

function getLocalFile(): string {
  const custom = process.env.LOCAL_ECONOMY_STORE_FILE;
  if (custom && custom.trim().length > 0 && !isProductionEnvironment()) {
    return path.resolve(custom.trim());
  }
  const roomCustom = process.env.LOCAL_STORE_FILE;
  if (roomCustom && roomCustom.trim().length > 0 && !isProductionEnvironment()) {
    const base = path.resolve(roomCustom.trim());
    return base.replace(/\.json$/, '') + '-economy.json';
  }
  return DEFAULT_LOCAL_FILE;
}

function getStoreInstance() {
  const siteID = (process.env.NETLIFY_SITE_ID || process.env.SITE_ID || '').trim();
  const token = (process.env.NETLIFY_BLOBS_TOKEN || process.env.NETLIFY_AUTH_TOKEN || '').trim();
  const apiURL = (process.env.NETLIFY_API_URL || '').trim();
  if (!siteID || !token) {
    throw new StorageUnavailableError(
      'Netlify Blobs API access requires NETLIFY_SITE_ID and NETLIFY_BLOBS_TOKEN.',
      'STORAGE_CONFIG_ERROR'
    );
  }
  const opts: { name: string; siteID: string; token: string; apiURL?: string } = {
    name: ECONOMY_STORE_NAME,
    siteID,
    token,
  };
  if (apiURL) opts.apiURL = apiURL;
  return getStore(opts);
}

function shouldUseNetlify(): boolean {
  const siteID = (process.env.NETLIFY_SITE_ID || process.env.SITE_ID || '').trim();
  const token = (process.env.NETLIFY_BLOBS_TOKEN || process.env.NETLIFY_AUTH_TOKEN || '').trim();
  return Boolean(siteID && token) || isProductionEnvironment();
}

function readLocal(): LocalEconomyStoreShape {
  const file = getLocalFile();
  if (!fs.existsSync(file)) {
    return { profiles: {}, recoveryIndex: {}, friendIndex: {}, leaderboard: null };
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as LocalEconomyStoreShape;
  } catch {
    throw new StorageUnavailableError('Local economy storage is corrupted or unreadable.');
  }
}

function writeLocal(data: LocalEconomyStoreShape): void {
  const file = getLocalFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

export class EconomyStorage {
  static async getProfile(
    accountId: string
  ): Promise<{ profile: InternalPlayerProfile | null; version: number; etag?: string }> {
    const key = `profile_${accountId}`;
    if (shouldUseNetlify()) {
      try {
        const store = getStoreInstance();
        const entry = await store.getWithMetadata(key, { type: 'json' });
        if (!entry || !entry.data) return { profile: null, version: 0 };
        const p = entry.data as InternalPlayerProfile;
        return { profile: p, version: p.version, etag: entry.etag };
      } catch (err) {
        if (err instanceof StorageUnavailableError) throw err;
        console.error(`[EconomyStorage] getProfile error for ${key}`);
        throw new StorageUnavailableError('Player profile storage is temporarily unavailable.');
      }
    }
    const local = readLocal();
    const entry = local.profiles[key];
    return entry ? { profile: structuredClone(entry.data), version: entry.version } : { profile: null, version: 0 };
  }

  static async saveProfile(
    profile: InternalPlayerProfile,
    expectedVersion?: number,
    expectedEtag?: string
  ): Promise<{ success: boolean; conflict?: boolean; error?: string }> {
    const key = `profile_${profile.accountId}`;
    const nextVersion = (expectedVersion ?? profile.version) + 1;
    const toSave: InternalPlayerProfile = {
      ...profile,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
    };

    if (shouldUseNetlify()) {
      try {
        const store = getStoreInstance();
        const res =
          expectedVersion === 0
            ? await store.setJSON(key, toSave, { onlyIfNew: true })
            : expectedEtag
            ? await store.setJSON(key, toSave, { onlyIfMatch: expectedEtag })
            : await store.setJSON(key, toSave);
        if (res && typeof res === 'object' && 'modified' in res && res.modified === false) {
          return { success: false, conflict: true, error: 'Concurrent profile update conflict' };
        }
        return { success: true };
      } catch (err) {
        if (err instanceof StorageUnavailableError) throw err;
        console.error(`[EconomyStorage] saveProfile error for ${key}`);
        throw new StorageUnavailableError('Failed to save player profile.');
      }
    }

    const local = readLocal();
    const existing = local.profiles[key];
    if (expectedVersion === 0 && existing) {
      return { success: false, conflict: true, error: 'Profile already exists' };
    }
    if (expectedVersion !== undefined && expectedVersion > 0 && (!existing || existing.version !== expectedVersion)) {
      return { success: false, conflict: true, error: 'Concurrent profile update conflict' };
    }
    local.profiles[key] = { data: structuredClone(toSave), version: nextVersion };
    writeLocal(local);
    return { success: true };
  }

  static async setRecoveryIndex(recoveryHash: string, accountId: string): Promise<void> {
    const key = `rec_${recoveryHash}`;
    if (shouldUseNetlify()) {
      const store = getStoreInstance();
      await store.setJSON(key, { accountId });
      return;
    }
    const local = readLocal();
    local.recoveryIndex[recoveryHash] = accountId;
    writeLocal(local);
  }

  static async getAccountIdByRecoveryHash(recoveryHash: string): Promise<string | null> {
    const key = `rec_${recoveryHash}`;
    if (shouldUseNetlify()) {
      const store = getStoreInstance();
      const data = (await store.get(key, { type: 'json' })) as { accountId?: string } | null;
      return data?.accountId ?? null;
    }
    return readLocal().recoveryIndex[recoveryHash] ?? null;
  }

  static async setFriendIndex(friendCode: string, accountId: string): Promise<void> {
    const clean = friendCode.toUpperCase();
    const key = `friend_${clean}`;
    if (shouldUseNetlify()) {
      const store = getStoreInstance();
      await store.setJSON(key, { accountId });
      return;
    }
    const local = readLocal();
    local.friendIndex[clean] = accountId;
    writeLocal(local);
  }

  static async getLeaderboard(): Promise<{ doc: LeaderboardIndexDoc; etag?: string }> {
    const empty: LeaderboardIndexDoc = {
      version: 0,
      entries: {},
      weeklyKey: '',
      weeklyScores: {},
      monthlyKey: '',
      monthlyScores: {},
      seasonId: 'season_1',
      seasonScores: {},
    };
    if (shouldUseNetlify()) {
      try {
        const store = getStoreInstance();
        const entry = await store.getWithMetadata('leaderboard_index', { type: 'json' });
        if (!entry || !entry.data) return { doc: empty };
        return { doc: entry.data as LeaderboardIndexDoc, etag: entry.etag };
      } catch (err) {
        if (err instanceof StorageUnavailableError) throw err;
        console.error('[EconomyStorage] getLeaderboard error');
        throw new StorageUnavailableError('Leaderboard storage temporarily unavailable.');
      }
    }
    const local = readLocal();
    return { doc: local.leaderboard ? structuredClone(local.leaderboard) : empty };
  }

  static async saveLeaderboard(
    doc: LeaderboardIndexDoc,
    expectedVersion: number,
    expectedEtag?: string
  ): Promise<{ success: boolean; conflict?: boolean }> {
    const next: LeaderboardIndexDoc = { ...doc, version: expectedVersion + 1 };
    if (shouldUseNetlify()) {
      try {
        const store = getStoreInstance();
        const res =
          expectedVersion === 0
            ? await store.setJSON('leaderboard_index', next, { onlyIfNew: true })
            : expectedEtag
            ? await store.setJSON('leaderboard_index', next, { onlyIfMatch: expectedEtag })
            : await store.setJSON('leaderboard_index', next);
        if (res && typeof res === 'object' && 'modified' in res && res.modified === false) {
          return { success: false, conflict: true };
        }
        return { success: true };
      } catch (err) {
        if (err instanceof StorageUnavailableError) throw err;
        throw new StorageUnavailableError('Failed to update leaderboard.');
      }
    }
    const local = readLocal();
    if (local.leaderboard && local.leaderboard.version !== expectedVersion) {
      return { success: false, conflict: true };
    }
    local.leaderboard = structuredClone(next);
    writeLocal(local);
    return { success: true };
  }

  static async deleteProfileForTest(accountId: string): Promise<void> {
    if (isProductionEnvironment()) return;
    const local = readLocal();
    delete local.profiles[`profile_${accountId}`];
    writeLocal(local);
  }
}
