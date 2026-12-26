import { getStore } from '@netlify/blobs';
import fs from 'fs';
import path from 'path';
import { InternalRoom } from '../types/game';

const STORE_NAME = 'secret-agent-rooms';
const LOCAL_STORE_DIR = path.resolve(process.cwd(), '.netlify/blobs-local');
const LOCAL_STORE_FILE = path.join(LOCAL_STORE_DIR, 'rooms.json');

function getLocalStoreFile(): string {
  const custom = process.env.LOCAL_STORE_FILE;
  if (custom && custom.trim().length > 0 && !isProductionEnvironment()) {
    return path.resolve(custom.trim());
  }
  return LOCAL_STORE_FILE;
}

export class StorageUnavailableError extends Error {
  public readonly code: 'STORAGE_UNAVAILABLE' | 'STORAGE_CONFIG_ERROR';

  constructor(message: string, code: 'STORAGE_UNAVAILABLE' | 'STORAGE_CONFIG_ERROR' = 'STORAGE_UNAVAILABLE') {
    super(message);
    this.name = 'StorageUnavailableError';
    this.code = code;
  }
}

interface LocalStoreData {
  rooms: Record<string, { data: InternalRoom; version: number; updatedAt: string }>;
}

/**
 * Validate minimal structural integrity of a persisted room object.
 */
function isValidStoredRoom(data: unknown): data is InternalRoom {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const r = data as Record<string, unknown>;
  return (
    typeof r.roomCode === 'string' &&
    r.roomCode.length > 0 &&
    typeof r.status === 'string' &&
    typeof r.version === 'number' &&
    Number.isFinite(r.version) &&
    Array.isArray(r.players)
  );
}

/**
 * Check if the runtime is Netlify Production (or AWS Lambda).
 */
export function isProductionEnvironment(): boolean {
  return process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function getNetlifyBlobsCredentials(): {
  siteID: string;
  token: string;
  apiURL: string;
} {
  const siteID = (process.env.NETLIFY_SITE_ID || process.env.SITE_ID || '').trim();
  const token = (process.env.NETLIFY_BLOBS_TOKEN || process.env.NETLIFY_AUTH_TOKEN || '').trim();
  const apiURL = (process.env.NETLIFY_API_URL || '').trim();
  return { siteID, token, apiURL };
}

/**
 * Return the names (never values) of missing Netlify Blobs API credential variables.
 */
export function getMissingNetlifyBlobsConfig(): string[] {
  const { siteID, token } = getNetlifyBlobsCredentials();
  const missing: string[] = [];
  if (!siteID) missing.push('NETLIFY_SITE_ID');
  if (!token) missing.push('NETLIFY_BLOBS_TOKEN');
  return missing;
}

/**
 * Check if Netlify Blobs API access credentials (Site ID and Personal Access Token)
 * are configured for strong-consistency origin storage access.
 */
export function isNetlifyBlobsAvailable(): boolean {
  return getMissingNetlifyBlobsConfig().length === 0;
}

/**
 * Get Netlify Blobs store instance using documented API-access configuration.
 * Connecting via siteID and token routes directly to the origin database (https://api.netlify.com/api/v1/blobs),
 * which guarantees origin-backed strong consistency without relying on edge caching or uncachedEdgeURL.
 */
export function getNetlifyStore() {
  const { siteID, token, apiURL } = getNetlifyBlobsCredentials();

  if (!siteID || !token) {
    throw new StorageUnavailableError(
      'Netlify Blobs API access requires NETLIFY_SITE_ID and NETLIFY_BLOBS_TOKEN environment variables.',
      'STORAGE_CONFIG_ERROR'
    );
  }

  const options: { name: string; siteID: string; token: string; apiURL?: string } = {
    name: STORE_NAME,
    siteID,
    token,
  };
  if (apiURL) {
    options.apiURL = apiURL;
  }

  return getStore(options);
}

/**
 * Read local persistent store (for local dev and testing).
 * Distinguishes missing store file (empty) from corrupted JSON (StorageUnavailableError).
 */
function readLocalStore(): LocalStoreData {
  const storeFile = getLocalStoreFile();
  if (!fs.existsSync(storeFile)) {
    return { rooms: {} };
  }
  try {
    const raw = fs.readFileSync(storeFile, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new StorageUnavailableError('Local room storage format is corrupted.');
    }
    const rooms = (parsed as { rooms?: unknown }).rooms;
    if (!rooms || typeof rooms !== 'object' || Array.isArray(rooms)) {
      throw new StorageUnavailableError('Local room storage index is corrupted.');
    }
    return parsed as LocalStoreData;
  } catch (err) {
    if (err instanceof StorageUnavailableError) throw err;
    console.error('[Storage] Failed to parse local store.');
    throw new StorageUnavailableError('Local room storage is corrupted or unreadable.');
  }
}

/**
 * Write local persistent store.
 */
function writeLocalStore(data: LocalStoreData): void {
  const storeFile = getLocalStoreFile();
  const storeDir = path.dirname(storeFile);
  try {
    if (!fs.existsSync(storeDir)) {
      fs.mkdirSync(storeDir, { recursive: true });
    }
    fs.writeFileSync(storeFile, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    console.error('[Storage] Failed to write local store.');
    throw new StorageUnavailableError('Unable to persist room state to local storage.');
  }
}

export class RoomStorage {
  /**
   * Retrieve a room by its 6-character code directly from authoritative storage.
   * Returns { room: null } ONLY when the room genuinely does not exist.
   * Throws StorageUnavailableError on storage outages, missing prod config, or malformed data.
   */
  static async getRoom(
    roomCode: string
  ): Promise<{ room: InternalRoom | null; version?: number; etag?: string }> {
    const key = `room_${roomCode.toUpperCase()}`;

    // 1. Fetch from Netlify Blobs if API credentials are configured
    if (isNetlifyBlobsAvailable()) {
      try {
        const store = getNetlifyStore();
        const res = await store.getWithMetadata(key, { type: 'json' });
        if (!res || res.data === null || res.data === undefined) {
          return { room: null };
        }
        if (!isValidStoredRoom(res.data)) {
          console.error(`[Storage] Malformed room record encountered for key ${key}.`);
          throw new StorageUnavailableError('Stored room record is malformed.', 'STORAGE_UNAVAILABLE');
        }
        const room = res.data;
        const version = typeof res.metadata?.version === 'number' ? res.metadata.version : room.version;
        return { room, version, etag: res.etag };
      } catch (err) {
        if (err instanceof StorageUnavailableError) {
          throw err;
        }
        console.error(
          `[Storage] Netlify Blobs getRoom failure for ${key}:`,
          err instanceof Error ? err.name : 'UnknownError'
        );
        throw new StorageUnavailableError(
          'Cloud storage is temporarily unavailable. Please retry.',
          'STORAGE_UNAVAILABLE'
        );
      }
    } else if (isProductionEnvironment()) {
      // In production without configured API credentials, NEVER read from local disk or return null
      throw new StorageUnavailableError(
        'Production cloud storage is unconfigured. Netlify Site ID (NETLIFY_SITE_ID) and Personal Access Token (NETLIFY_BLOBS_TOKEN) must be configured in Netlify environment variables.',
        'STORAGE_CONFIG_ERROR'
      );
    }

    // 2. Local fallback (only for local development & unit test runs)
    const local = readLocalStore();
    const entry = local.rooms[key];
    if (!entry) return { room: null };
    if (!isValidStoredRoom(entry.data)) {
      console.error(`[Storage] Malformed local room record encountered for key ${key}.`);
      throw new StorageUnavailableError('Stored room record is malformed.', 'STORAGE_UNAVAILABLE');
    }
    return { room: entry.data, version: entry.version };
  }

  /**
   * Save a room with strict conditional write support:
   * - onlyIfNew: atomic CAS rejection if room code already exists on the storage server
   * - expectedVersion: ETag-based optimistic concurrency rejection if modified concurrently
   */
  static async saveRoom(
    room: InternalRoom,
    options?: { onlyIfNew?: boolean; expectedVersion?: number }
  ): Promise<{ success: boolean; error?: string; code?: string }> {
    const key = `room_${room.roomCode.toUpperCase()}`;
    const nextVersion = (room.version || 0) + 1;
    const roomToSave: InternalRoom = {
      ...room,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
    };

    if (isNetlifyBlobsAvailable()) {
      try {
        const store = getNetlifyStore();

        // A. Room Creation: Atomic uniqueness via onlyIfNew (if-none-match: *)
        if (options?.onlyIfNew) {
          const writeRes = await store.setJSON(key, roomToSave, {
            onlyIfNew: true,
            metadata: { version: nextVersion, roomCode: room.roomCode },
          });
          if (writeRes && 'modified' in writeRes && writeRes.modified === false) {
            return { success: false, error: 'Room code already exists', code: 'ROOM_EXISTS' };
          }
          return { success: true };
        }

        // B. Room Update: Version verification and atomic ETag conditional write (if-match)
        if (typeof options?.expectedVersion === 'number') {
          const current = await store.getWithMetadata(key, { type: 'json' });
          if (!current || current.data === null || current.data === undefined) {
            return { success: false, error: 'Room does not exist', code: 'ROOM_NOT_FOUND' };
          }
          if (!isValidStoredRoom(current.data)) {
            console.error(`[Storage] Malformed room record during CAS save for ${key}.`);
            return {
              success: false,
              error: 'Cloud storage returned malformed room data.',
              code: 'STORAGE_UNAVAILABLE',
            };
          }

          const currentVersion =
            typeof current.metadata?.version === 'number'
              ? current.metadata.version
              : current.data.version;

          if (currentVersion !== options.expectedVersion) {
            return { success: false, error: 'Concurrent room update conflict', code: 'CONCURRENT_CONFLICT' };
          }

          if (!current.etag) {
            console.error(`[Storage] Missing ETag for CAS write on ${key}.`);
            return {
              success: false,
              error: 'Cloud storage could not verify atomic write token.',
              code: 'STORAGE_UNAVAILABLE',
            };
          }

          // Atomic ETag conditional write: rejects if another write succeeded in the interim
          const writeRes = await store.setJSON(key, roomToSave, {
            onlyIfMatch: current.etag,
            metadata: { version: nextVersion, roomCode: room.roomCode },
          });

          if (writeRes && 'modified' in writeRes && writeRes.modified === false) {
            return { success: false, error: 'Concurrent room update conflict', code: 'CONCURRENT_CONFLICT' };
          }

          return { success: true };
        }

        // C. Unconditional write (initialization/admin reset)
        await store.setJSON(key, roomToSave, {
          metadata: { version: nextVersion, roomCode: room.roomCode },
        });
        return { success: true };
      } catch (err) {
        if (err instanceof StorageUnavailableError) {
          return { success: false, error: err.message, code: err.code };
        }
        console.error(
          `[Storage] Netlify Blobs saveRoom failure for ${key}:`,
          err instanceof Error ? err.name : 'UnknownError'
        );
        return {
          success: false,
          error: 'Cloud storage is temporarily unavailable. Please retry.',
          code: 'STORAGE_UNAVAILABLE',
        };
      }
    } else if (isProductionEnvironment()) {
      return {
        success: false,
        error:
          'Production cloud storage is unconfigured. Netlify Site ID (NETLIFY_SITE_ID) and Personal Access Token (NETLIFY_BLOBS_TOKEN) must be configured in Netlify environment variables.',
        code: 'STORAGE_CONFIG_ERROR',
      };
    }

    // Local persistent storage (only for local development and unit tests)
    try {
      const local = readLocalStore();
      const existing = local.rooms[key];

      if (options?.onlyIfNew && existing) {
        return { success: false, error: 'Room code already exists', code: 'ROOM_EXISTS' };
      }

      if (typeof options?.expectedVersion === 'number') {
        if (!existing || existing.version !== options.expectedVersion) {
          return { success: false, error: 'Concurrent room update conflict', code: 'CONCURRENT_CONFLICT' };
        }
      }

      local.rooms[key] = {
        data: roomToSave,
        version: nextVersion,
        updatedAt: roomToSave.updatedAt,
      };
      writeLocalStore(local);
      return { success: true };
    } catch (err) {
      if (err instanceof StorageUnavailableError) {
        return { success: false, error: err.message, code: err.code };
      }
      return {
        success: false,
        error: 'Local room storage failure.',
        code: 'STORAGE_UNAVAILABLE',
      };
    }
  }

  /**
   * Delete a room. Never falls through to local disk when Netlify Blobs is configured.
   */
  static async deleteRoom(roomCode: string): Promise<boolean> {
    const key = `room_${roomCode.toUpperCase()}`;

    if (isNetlifyBlobsAvailable()) {
      try {
        const store = getNetlifyStore();
        await store.delete(key);
        return true;
      } catch (err) {
        console.error(
          `[Storage] Netlify Blobs deleteRoom failure for ${key}:`,
          err instanceof Error ? err.name : 'UnknownError'
        );
        return false;
      }
    } else if (isProductionEnvironment()) {
      return false;
    }

    try {
      const local = readLocalStore();
      if (local.rooms[key]) {
        delete local.rooms[key];
        writeLocalStore(local);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }
}
