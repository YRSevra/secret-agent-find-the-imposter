import type { Handler, HandlerEvent } from '@netlify/functions';
import { RoomManager } from '../../src/server/roomManager';
import { EconomyManager } from '../../src/server/economyManager';
import {
  isProductionEnvironment,
  isNetlifyBlobsAvailable,
  getMissingNetlifyBlobsConfig,
} from '../../src/server/storage';
import {
  classifyAction,
  getClientKey,
  InstanceRateLimiter,
} from '../../src/server/rateLimiter';
import { GameApiRequest } from '../../src/types/game';

/**
 * Maximum accepted request payload size (16 KiB).
 * Legitimate game messages/answers are under 1 KiB; 16 KiB gives generous headroom for Unicode JSON
 * while blocking oversized payload attacks before JSON parsing.
 */
export const MAX_REQUEST_BODY_BYTES = 16 * 1024;
const MAX_BASE64_BODY_CHARS = Math.ceil((MAX_REQUEST_BODY_BYTES * 4) / 3) + 4;

const DEV_FALLBACK_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:8888',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:8888',
];

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

function getAllowedOrigins(): Set<string> {
  const configured = process.env.ALLOWED_ORIGINS;
  if (configured && configured.trim().length > 0) {
    return new Set(
      configured
        .split(',')
        .map(normalizeOrigin)
        .filter(Boolean)
    );
  }

  // Never fall back to wildcard '*' in production (or anywhere).
  // In non-production only, allow explicit local dev/test origins.
  if (!isProductionEnvironment()) {
    return new Set(DEV_FALLBACK_ALLOWED_ORIGINS.map(normalizeOrigin));
  }

  return new Set();
}

function getHeaderCaseInsensitive(
  headers: HandlerEvent['headers'],
  name: string
): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target && typeof v === 'string') {
      return v;
    }
  }
  return undefined;
}

function evaluateCors(event: HandlerEvent): {
  allowed: boolean;
  headers: Record<string, string>;
} {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    'X-RateLimit-Scope': 'instance',
  };

  const requestOrigin = getHeaderCaseInsensitive(event.headers, 'origin');
  // Non-browser, curl, same-origin, or server-to-server calls without an Origin header
  if (!requestOrigin) {
    return { allowed: true, headers };
  }

  const allowedOrigins = getAllowedOrigins();
  if (allowedOrigins.has(normalizeOrigin(requestOrigin))) {
    headers['Access-Control-Allow-Origin'] = requestOrigin.trim();
    return { allowed: true, headers };
  }

  return { allowed: false, headers };
}

function parseRequestBody(event: HandlerEvent):
  | { ok: true; payload: GameApiRequest }
  | { ok: false; statusCode: number; code: string; error: string } {
  const rawBody = event.body;

  if (typeof rawBody !== 'string' || rawBody.trim().length === 0) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_PAYLOAD',
      error: 'Request payload is empty or missing required action.',
    };
  }

  let decodedBody: string;
  if (event.isBase64Encoded) {
    if (rawBody.length > MAX_BASE64_BODY_CHARS) {
      return {
        ok: false,
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload exceeds maximum allowed size.',
      };
    }
    const buf = Buffer.from(rawBody, 'base64');
    if (buf.byteLength > MAX_REQUEST_BODY_BYTES) {
      return {
        ok: false,
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload exceeds maximum allowed size.',
      };
    }
    decodedBody = buf.toString('utf8');
  } else {
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BODY_BYTES) {
      return {
        ok: false,
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload exceeds maximum allowed size.',
      };
    }
    decodedBody = rawBody;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodedBody);
  } catch {
    return {
      ok: false,
      statusCode: 400,
      code: 'MALFORMED_JSON',
      error: 'Malformed JSON payload transmitted to agency terminal.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_PAYLOAD',
      error: 'Request payload must be a JSON object.',
    };
  }

  const action = (parsed as { action?: unknown }).action;
  if (typeof action !== 'string' || action.trim().length === 0) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_PAYLOAD',
      error: 'Request payload must include a valid action string.',
    };
  }

  return { ok: true, payload: parsed as GameApiRequest };
}

export const handler: Handler = async (event) => {
  // 1. Evaluate CORS allowlist (never falls back to '*' in production)
  const cors = evaluateCors(event);
  if (!cors.allowed) {
    return {
      statusCode: 403,
      headers: cors.headers,
      body: JSON.stringify({
        success: false,
        error: 'Origin is not permitted to access this endpoint.',
        code: 'ORIGIN_FORBIDDEN',
      }),
    };
  }

  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: cors.headers,
      body: '',
    };
  }

  // 2. Guard production environment: verify strong-consistency API access credentials
  if (isProductionEnvironment() && !isNetlifyBlobsAvailable()) {
    const missingVars = getMissingNetlifyBlobsConfig();
    console.error(
      `[CRITICAL] Netlify production environment detected without required Blobs API credentials. Missing in Functions runtime: ${missingVars.join(', ')}. ` +
        'Verify both variables are scoped to Functions in the Production deploy context and redeploy the site.'
    );
    return {
      statusCode: 503,
      headers: cors.headers,
      body: JSON.stringify({
        success: false,
        error:
          'Agency production cloud storage is unconfigured. Netlify Site ID (NETLIFY_SITE_ID) and Personal Access Token (NETLIFY_BLOBS_TOKEN) must be configured in Netlify environment variables.',
        code: 'STORAGE_CONFIG_ERROR',
      }),
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: cors.headers,
      body: JSON.stringify({
        success: false,
        error: 'Method Not Allowed. Use POST with JSON payload.',
        code: 'METHOD_NOT_ALLOWED',
      }),
    };
  }

  // 3. Enforce request body size, JSON validity, and object shape before routing
  const parsedResult = parseRequestBody(event);
  if (!parsedResult.ok) {
    return {
      statusCode: parsedResult.statusCode,
      headers: cors.headers,
      body: JSON.stringify({
        success: false,
        error: parsedResult.error,
        code: parsedResult.code,
      }),
    };
  }

  const payload = parsedResult.payload;

  // 4. Best-effort per-instance rate limiting (see rateLimiter.ts for multi-instance limitation)
  const clientKey = getClientKey(event.headers || {});
  const authGate = InstanceRateLimiter.isBlockedByAuthFailures(clientKey);
  if (!authGate.allowed) {
    return {
      statusCode: 429,
      headers: {
        ...cors.headers,
        'Retry-After': String(authGate.retryAfterSeconds),
      },
      body: JSON.stringify({
        success: false,
        error: 'Too many unauthorized attempts. Please wait before retrying.',
        code: 'RATE_LIMITED',
      }),
    };
  }

  const category = classifyAction(payload.action);
  const limitRes = InstanceRateLimiter.check(clientKey, category);
  if (!limitRes.allowed) {
    return {
      statusCode: 429,
      headers: {
        ...cors.headers,
        'Retry-After': String(limitRes.retryAfterSeconds),
      },
      body: JSON.stringify({
        success: false,
        error: 'Too many requests. Please slow down and try again shortly.',
        code: 'RATE_LIMITED',
      }),
    };
  }

  const response = payload.action.startsWith('ECO_')
    ? await EconomyManager.handleRequest(payload as unknown as Record<string, unknown>)
    : await RoomManager.handleRequest(payload);

  let statusCode = 200;
  if (!response.success) {
    if (response.code === 'ROOM_NOT_FOUND') statusCode = 404;
    else if (response.code === 'UNAUTHORIZED') {
      statusCode = 401;
      InstanceRateLimiter.recordAuthFailure(clientKey);
    } else if (
      response.code === 'FORBIDDEN' ||
      response.code === 'HOST_ONLY' ||
      response.code === 'NOT_IMPOSTER'
    ) {
      statusCode = 403;
      InstanceRateLimiter.recordAuthFailure(clientKey);
    } else if (response.code === 'STORAGE_UNAVAILABLE' || response.code === 'STORAGE_CONFIG_ERROR') {
      statusCode = 503;
    } else {
      statusCode = 400;
    }
  }

  return {
    statusCode,
    headers: cors.headers,
    body: JSON.stringify(response),
  };
};
