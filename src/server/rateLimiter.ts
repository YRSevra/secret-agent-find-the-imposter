/**
 * P0 Fix 05: Best-Effort Per-Instance Rate Limiter
 *
 * IMPORTANT ARCHITECTURAL LIMITATION:
 * Netlify Functions are stateless and can scale across multiple concurrent instances.
 * This limiter uses an in-memory fixed-window Map scoped to a single runtime instance
 * (isDistributed = false). It mitigates bursts and abuse on a warm instance in local dev,
 * tests, and single-instance traffic, but it is NOT a globally distributed rate limiter.
 *
 * True distributed production enforcement requires an external atomic store
 * (e.g., Upstash Redis or Netlify Edge rate-limiting rules). No paid service has been
 * added without explicit project approval.
 */

import crypto from 'crypto';

export type RateLimitCategory = 'ROOM_ACCESS' | 'READ_STATUS' | 'GAMEPLAY_ACTION' | 'AUTH_FAILURE';

interface RateLimitRule {
  limit: number;
  windowMs: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  category: RateLimitCategory;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  isDistributed: false;
}

export const RATE_LIMIT_RULES: Record<RateLimitCategory, RateLimitRule> = {
  ROOM_ACCESS: { limit: 20, windowMs: 60_000 }, // CREATE_ROOM, JOIN_ROOM (anti-enumeration)
  READ_STATUS: { limit: 240, windowMs: 60_000 }, // Polling & reads (supports 8 players on shared Wi-Fi)
  GAMEPLAY_ACTION: { limit: 120, windowMs: 60_000 }, // Votes, chat, turns, rematch, host actions (8p shared Wi-Fi)
  AUTH_FAILURE: { limit: 15, windowMs: 60_000 }, // Repeated 401/403 attempts (anti-brute-force)
};

const READ_ACTIONS = new Set([
  'GET_ROOM',
  'GET_DISCUSSION',
  'GET_VOTING',
  'GET_DUEL_GUESS',
  'GET_MY_ROLE',
  'GET_MATCH',
  'GET_SCOREBOARD',
  'GET_FINAL_RESULTS',
  'GET_PLAYER_STATISTICS',
  'GET_MATCH_HISTORY',
  'GET_REMATCH_STATUS',
  'GET_MATCH_ARCHIVE',
]);

const ROOM_ACCESS_ACTIONS = new Set(['CREATE_ROOM', 'JOIN_ROOM']);

const MAX_BUCKETS = 1_000;
const buckets = new Map<string, BucketEntry>();

export function classifyAction(action: string): RateLimitCategory {
  if (ROOM_ACCESS_ACTIONS.has(action)) return 'ROOM_ACCESS';
  if (READ_ACTIONS.has(action)) return 'READ_STATUS';
  return 'GAMEPLAY_ACTION';
}

/**
 * Derive a privacy-preserving hashed client key (no raw IP retained in memory).
 */
export function getClientKey(headers: Record<string, string | undefined>): string {
  const nfIp = headers['x-nf-client-connection-ip'] || headers['X-Nf-Client-Connection-Ip'];
  const forwarded = headers['x-forwarded-for'] || headers['X-Forwarded-For'];
  const raw = (nfIp || (forwarded ? forwarded.split(',')[0] : '') || 'unknown-client').trim();
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function pruneExpired(nowMs: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets.entries()) {
    if (nowMs >= entry.resetAt) {
      buckets.delete(key);
    }
  }
  // Hard cap protection if still over limit under flood
  if (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) buckets.delete(oldestKey);
  }
}

export class InstanceRateLimiter {
  static readonly isDistributed = false as const;

  static check(
    clientKey: string,
    category: RateLimitCategory,
    nowMs: number = Date.now()
  ): RateLimitResult {
    const rule = RATE_LIMIT_RULES[category];
    const bucketKey = `${category}:${clientKey}`;
    const existing = buckets.get(bucketKey);

    if (!existing || nowMs >= existing.resetAt) {
      pruneExpired(nowMs);
      const resetAt = nowMs + rule.windowMs;
      buckets.set(bucketKey, { count: 1, resetAt });
      return {
        allowed: true,
        category,
        limit: rule.limit,
        remaining: Math.max(0, rule.limit - 1),
        retryAfterSeconds: Math.ceil(rule.windowMs / 1000),
        isDistributed: false,
      };
    }

    if (existing.count >= rule.limit) {
      return {
        allowed: false,
        category,
        limit: rule.limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
        isDistributed: false,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      category,
      limit: rule.limit,
      remaining: Math.max(0, rule.limit - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
      isDistributed: false,
    };
  }

  static isBlockedByAuthFailures(clientKey: string, nowMs: number = Date.now()): RateLimitResult {
    const rule = RATE_LIMIT_RULES.AUTH_FAILURE;
    const bucketKey = `AUTH_FAILURE:${clientKey}`;
    const existing = buckets.get(bucketKey);

    if (!existing || nowMs >= existing.resetAt) {
      return {
        allowed: true,
        category: 'AUTH_FAILURE',
        limit: rule.limit,
        remaining: rule.limit,
        retryAfterSeconds: 0,
        isDistributed: false,
      };
    }

    if (existing.count >= rule.limit) {
      return {
        allowed: false,
        category: 'AUTH_FAILURE',
        limit: rule.limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
        isDistributed: false,
      };
    }

    return {
      allowed: true,
      category: 'AUTH_FAILURE',
      limit: rule.limit,
      remaining: Math.max(0, rule.limit - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
      isDistributed: false,
    };
  }

  static recordAuthFailure(clientKey: string, nowMs: number = Date.now()): void {
    this.check(clientKey, 'AUTH_FAILURE', nowMs);
  }

  static resetForTest(): void {
    buckets.clear();
  }
}
