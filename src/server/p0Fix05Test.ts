/**
 * P0 Fix 05 Comprehensive Backend & Infrastructure Hardening Test Suite (Tests A - Z)
 *
 * Covers:
 * - Authentication (A-H): setReady, startGame, leaveRoom, submitVote, invalid token,
 *   cross-player impersonation, non-host host-only actions, valid actions.
 * - Storage (I-M): missing room 404, Blobs read failure 503, write failure, delete failure,
 *   malformed stored data, recovery after transient outage.
 * - CORS (N-Q): allowed origin, disallowed origin, OPTIONS preflight, missing Origin.
 * - Request Validation (R-V): valid payload, malformed JSON, oversized body (413, raw + base64),
 *   empty body / missing action, invalid shape.
 * - Rate Limiting (W-Z): repeated requests hit 429 + Retry-After, retry recovery,
 *   legitimate players unaffected, honest single-instance limitation disclosure.
 */

import { RoomStorage } from './storage';
import { InstanceRateLimiter } from './rateLimiter';
import { handler, MAX_REQUEST_BODY_BYTES } from '../../netlify/functions/game';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';
import { ApiResponse, RoomSessionResult } from '../types/game';

interface TestClient {
  id: string;
  token: string;
  name: string;
}

const createdRoomCodes: string[] = [];
let passed = 0;
let total = 0;

function assert(condition: boolean, message: string): void {
  total++;
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exitCode = 1;
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASS: ${message}`);
  passed++;
}

const mockContext: HandlerContext = {
  callbackWaitsForEmptyEventLoop: true,
  functionName: 'game',
  functionVersion: '1',
  invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:game',
  memoryLimitInMB: '1024',
  awsRequestId: 'p0-fix-05-test',
  logGroupName: '/aws/lambda/game',
  logStreamName: 'p0-fix-05',
  getRemainingTimeInMillis: () => 5000,
  done: () => {},
  fail: () => {},
  succeed: () => {},
};

function makeEvent(overrides: Partial<HandlerEvent> & { ip?: string }): HandlerEvent {
  const ip = overrides.ip || '203.0.113.10';
  return {
    rawUrl: 'https://secret-agent.netlify.app/.netlify/functions/game',
    rawQuery: '',
    path: '/.netlify/functions/game',
    httpMethod: overrides.httpMethod || 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-nf-client-connection-ip': ip,
      ...(overrides.headers || {}),
    },
    multiValueHeaders: {},
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    body: overrides.body === undefined ? null : overrides.body,
    isBase64Encoded: overrides.isBase64Encoded || false,
  };
}

async function callHandler<T>(
  body: unknown,
  opts?: { ip?: string; headers?: Record<string, string>; method?: string; rawBody?: string | null; isBase64Encoded?: boolean }
): Promise<{ statusCode: number; headers: Record<string, string>; payload: ApiResponse<T> }> {
  const res = (await handler(
    makeEvent({
      ip: opts?.ip,
      httpMethod: opts?.method || 'POST',
      headers: opts?.headers,
      body: opts?.rawBody !== undefined ? opts.rawBody : JSON.stringify(body),
      isBase64Encoded: opts?.isBase64Encoded,
    }),
    mockContext
  )) as HandlerResponse;
  return {
    statusCode: res.statusCode,
    headers: (res.headers || {}) as Record<string, string>,
    payload: res.body ? (JSON.parse(res.body) as ApiResponse<T>) : ({ success: true } as ApiResponse<T>),
  };
}

async function setup3PlayerRoom(ipPrefix: string): Promise<{ code: string; host: TestClient; p2: TestClient; p3: TestClient }> {
  const h = await callHandler<RoomSessionResult>(
    { action: 'CREATE_ROOM', displayName: 'HARDEN_H', avatarId: 'falcon', gameMode: 'classic' },
    { ip: `${ipPrefix}.1` }
  );
  const code = h.payload.data!.room.roomCode;
  createdRoomCodes.push(code);

  const p2Res = await callHandler<RoomSessionResult>(
    { action: 'JOIN_ROOM', roomCode: code, displayName: 'HARDEN_B', avatarId: 'ghost' },
    { ip: `${ipPrefix}.2` }
  );
  const p3Res = await callHandler<RoomSessionResult>(
    { action: 'JOIN_ROOM', roomCode: code, displayName: 'HARDEN_C', avatarId: 'viper' },
    { ip: `${ipPrefix}.3` }
  );

  return {
    code,
    host: { id: h.payload.data!.player.playerId, token: h.payload.data!.sessionToken, name: 'HARDEN_H' },
    p2: { id: p2Res.payload.data!.player.playerId, token: p2Res.payload.data!.sessionToken, name: 'HARDEN_B' },
    p3: { id: p3Res.payload.data!.player.playerId, token: p3Res.payload.data!.sessionToken, name: 'HARDEN_C' },
  };
}

async function runP0Fix05Tests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 05 REGRESSION SUITE: BACKEND & INFRASTRUCTURE HARDENING ');
  console.log('================================================================\n');

  const originalFetch = globalThis.fetch;
  const origEnv = {
    NETLIFY: process.env.NETLIFY,
    NETLIFY_SITE_ID: process.env.NETLIFY_SITE_ID,
    NETLIFY_BLOBS_TOKEN: process.env.NETLIFY_BLOBS_TOKEN,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
  };

  try {
    InstanceRateLimiter.resetForTest();

    // =========================================================================
    // AUTHENTICATION (Tests A - H)
    // =========================================================================
    console.log('--- AUTHENTICATION (TESTS A - H) ---');
    const authRoom = await setup3PlayerRoom('203.0.10');

    // A: Unauthenticated setReady
    const readyNoAuth = await callHandler(
      { action: 'SET_READY', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: 'bad_tok', isReady: true },
      { ip: '203.0.11.1' }
    );
    assert(readyNoAuth.statusCode === 401 && readyNoAuth.payload.code === 'UNAUTHORIZED', 'TEST A: Invalid setReady rejected (401)');

    // B: Unauthenticated startGame
    const startNoAuth = await callHandler(
      { action: 'START_GAME', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: 'bad_tok' },
      { ip: '203.0.11.2' }
    );
    assert(startNoAuth.statusCode === 401 && startNoAuth.payload.code === 'UNAUTHORIZED', 'TEST B: Invalid startGame rejected (401)');

    // C: Unauthenticated leaveRoom
    const leaveNoAuth = await callHandler(
      { action: 'LEAVE_ROOM', roomCode: authRoom.code, playerId: authRoom.p2.id, sessionToken: 'bad_tok' },
      { ip: '203.0.11.3' }
    );
    assert(leaveNoAuth.statusCode === 401 && leaveNoAuth.payload.code === 'UNAUTHORIZED', 'TEST C: Invalid leaveRoom rejected (401)');

    // E: Non-string token safely rejected without throwing
    const nonStrTok = await callHandler(
      { action: 'SET_READY', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: 12345, isReady: true },
      { ip: '203.0.11.4' }
    );
    assert(nonStrTok.statusCode === 400 || nonStrTok.statusCode === 401, 'TEST E: Non-string sessionToken rejected safely');

    // F: Cross-player identity impersonation
    const crossReady = await callHandler(
      { action: 'SET_READY', roomCode: authRoom.code, playerId: authRoom.p2.id, sessionToken: authRoom.p3.token, isReady: true },
      { ip: '203.0.11.5' }
    );
    assert(crossReady.statusCode === 401 && crossReady.payload.code === 'UNAUTHORIZED', 'TEST F: Cross-player setReady rejected (401)');

    // G: Non-host host-only action (startGame, closeRoom, transferHost)
    const nonHostStart = await callHandler(
      { action: 'START_GAME', roomCode: authRoom.code, playerId: authRoom.p2.id, sessionToken: authRoom.p2.token },
      { ip: '203.0.11.6' }
    );
    assert(nonHostStart.statusCode === 403 && nonHostStart.payload.code === 'HOST_ONLY', 'TEST G: Non-host startGame rejected (403 HOST_ONLY)');

    const nonHostClose = await callHandler(
      { action: 'CLOSE_ROOM', roomCode: authRoom.code, playerId: authRoom.p2.id, sessionToken: authRoom.p2.token },
      { ip: '203.0.11.7' }
    );
    assert(nonHostClose.statusCode === 403 && nonHostClose.payload.code === 'HOST_ONLY', 'TEST G: Non-host closeRoom rejected (403 HOST_ONLY)');

    const nonHostTransfer = await callHandler(
      { action: 'TRANSFER_HOST', roomCode: authRoom.code, playerId: authRoom.p2.id, sessionToken: authRoom.p2.token, targetPlayerId: authRoom.p3.id },
      { ip: '203.0.11.8' }
    );
    assert(nonHostTransfer.statusCode === 403 && nonHostTransfer.payload.code === 'HOST_ONLY', 'TEST G: Non-host transferHost rejected (403 HOST_ONLY)');

    // H: Valid player actions succeed
    for (const c of [authRoom.host, authRoom.p2, authRoom.p3]) {
      const okReady = await callHandler(
        { action: 'SET_READY', roomCode: authRoom.code, playerId: c.id, sessionToken: c.token, isReady: true },
        { ip: '203.0.11.9' }
      );
      assert(okReady.statusCode === 200 && okReady.payload.success, `TEST H: Valid setReady succeeded for ${c.name}`);
    }
    const okStart = await callHandler(
      { action: 'START_GAME', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: authRoom.host.token },
      { ip: '203.0.11.10' }
    );
    assert(okStart.statusCode === 200 && okStart.payload.success, 'TEST H: Valid host startGame succeeded');

    // D: Unauthenticated submitVote rejected
    await callHandler({ action: 'START_DISCUSSION', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: authRoom.host.token }, { ip: '203.0.11.10' });
    const { room: discRoom } = await RoomStorage.getRoom(authRoom.code);
    discRoom!.currentDiscussion!.status = 'COMPLETED';
    await RoomStorage.saveRoom(discRoom!);
    await callHandler({ action: 'START_VOTING', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: authRoom.host.token }, { ip: '203.0.11.10' });

    const voteNoAuth = await callHandler(
      { action: 'SUBMIT_VOTE', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: 'bad_tok', targetPlayerId: authRoom.p2.id },
      { ip: '203.0.11.11' }
    );
    assert(voteNoAuth.statusCode === 401 && voteNoAuth.payload.code === 'UNAUTHORIZED', 'TEST D: Invalid submitVote rejected (401)');

    // =========================================================================
    // STORAGE ERROR CLASSIFICATION (Tests I - M)
    // =========================================================================
    console.log('\n--- STORAGE ERROR CLASSIFICATION (TESTS I - M) ---');

    // I: Genuinely missing room returns 404 ROOM_NOT_FOUND
    const missingRes = await callHandler({ action: 'GET_ROOM', roomCode: 'ZZZZZZ' }, { ip: '203.0.12.1' });
    assert(missingRes.statusCode === 404 && missingRes.payload.code === 'ROOM_NOT_FOUND', 'TEST I: Missing room returns 404 ROOM_NOT_FOUND');

    // Configure simulated Netlify Blobs mode using mocked globalThis.fetch
    process.env.NETLIFY = 'true';
    process.env.NETLIFY_SITE_ID = 'site_test_05';
    process.env.NETLIFY_BLOBS_TOKEN = 'tok_test_05';

    // J: Storage read failure returns 503 STORAGE_UNAVAILABLE (not 404!)
    globalThis.fetch = async () => new Response('Upstream error', { status: 502 });
    const readFailRes = await callHandler({ action: 'GET_ROOM', roomCode: 'ABC234' }, { ip: '203.0.12.2' });
    assert(readFailRes.statusCode === 503 && readFailRes.payload.code === 'STORAGE_UNAVAILABLE', 'TEST J: Blobs read failure returns 503 STORAGE_UNAVAILABLE');
    assert(!JSON.stringify(readFailRes.payload).includes('tok_test_05'), 'TEST J: Error payload never leaks credentials');

    // K: Storage write failure handled safely (returns success: false, code: STORAGE_UNAVAILABLE)
    const writeFailRes = await RoomStorage.saveRoom({
      roomCode: 'WRFAIL',
      roomId: 'room_WRFAIL_1',
      hostPlayerId: 'op_1',
      gameMode: 'classic',
      status: 'WAITING',
      players: [],
      minPlayers: 3,
      maxPlayers: 8,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 0,
    });
    assert(!writeFailRes.success && writeFailRes.code === 'STORAGE_UNAVAILABLE', 'TEST K: Blobs write failure returns STORAGE_UNAVAILABLE');

    // L: Storage delete failure handled safely (returns false)
    const delFailRes = await RoomStorage.deleteRoom('WRFAIL');
    assert(delFailRes === false, 'TEST L: Blobs delete failure returns false safely');

    // M: Malformed stored room data returns 503 STORAGE_UNAVAILABLE (does not crash or return 404)
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      if (headers.get('accept')?.includes('signed-url')) {
        return new Response(JSON.stringify({ url: 'https://blobs-origin.example/room_BADDAT' }), { status: 200 });
      }
      return new Response(JSON.stringify({ corrupt: true }), {
        status: 200,
        headers: { 'content-type': 'application/json', etag: '"e1"' },
      });
    };
    const malformedRes = await callHandler({ action: 'GET_ROOM', roomCode: 'BADDAT' }, { ip: '203.0.12.3' });
    assert(malformedRes.statusCode === 503 && malformedRes.payload.code === 'STORAGE_UNAVAILABLE', 'TEST M: Malformed stored room returns 503 without crashing');

    // Recovery after transient storage failure: restore fetch & clear Blobs env
    globalThis.fetch = originalFetch;
    delete process.env.NETLIFY;
    delete process.env.NETLIFY_SITE_ID;
    delete process.env.NETLIFY_BLOBS_TOKEN;

    const recoveredRes = await callHandler({ action: 'GET_ROOM', roomCode: authRoom.code }, { ip: '203.0.12.4' });
    assert(recoveredRes.statusCode === 200 && recoveredRes.payload.success, 'Storage recovers cleanly after transient failure');

    // =========================================================================
    // CORS ALLOWLIST (Tests N - Q)
    // =========================================================================
    console.log('\n--- CORS ALLOWLIST (TESTS N - Q) ---');
    process.env.ALLOWED_ORIGINS = 'https://game-host.example, https://portal.example/';

    // N: Allowed origin echoed back
    const allowedCors = await callHandler(
      { action: 'GET_ROOM', roomCode: authRoom.code },
      { ip: '203.0.13.1', headers: { origin: 'https://game-host.example' } }
    );
    assert(allowedCors.statusCode === 200, 'TEST N: Allowed origin request succeeds');
    assert(allowedCors.headers['Access-Control-Allow-Origin'] === 'https://game-host.example', 'TEST N: Echoes exact allowed origin');
    assert(allowedCors.headers['Vary'] === 'Origin', 'TEST N: Includes Vary: Origin');

    // O: Disallowed origin rejected (403, no ACAO header)
    const blockedCors = await callHandler(
      { action: 'GET_ROOM', roomCode: authRoom.code },
      { ip: '203.0.13.2', headers: { origin: 'https://evil.example' } }
    );
    assert(blockedCors.statusCode === 403 && blockedCors.payload.code === 'ORIGIN_FORBIDDEN', 'TEST O: Disallowed origin rejected (403)');
    assert(blockedCors.headers['Access-Control-Allow-Origin'] === undefined, 'TEST O: No ACAO header sent for disallowed origin');

    // P: OPTIONS preflight for allowed origin returns 204; disallowed returns 403
    const preflightOk = await callHandler(null, { method: 'OPTIONS', rawBody: '', ip: '203.0.13.3', headers: { origin: 'https://portal.example' } });
    assert(preflightOk.statusCode === 204 && preflightOk.headers['Access-Control-Allow-Origin'] === 'https://portal.example', 'TEST P: Allowed OPTIONS preflight returns 204');
    const preflightBad = await callHandler(null, { method: 'OPTIONS', rawBody: '', ip: '203.0.13.4', headers: { origin: 'https://evil.example' } });
    assert(preflightBad.statusCode === 403, 'TEST P: Disallowed OPTIONS preflight rejected (403)');

    // Q: Missing Origin (server/curl/non-browser) allowed without wildcard ACAO
    const noOrigin = await callHandler({ action: 'GET_ROOM', roomCode: authRoom.code }, { ip: '203.0.13.5' });
    assert(noOrigin.statusCode === 200 && noOrigin.headers['Access-Control-Allow-Origin'] === undefined, 'TEST Q: Missing Origin allowed without wildcard *');

    // Production without ALLOWED_ORIGINS MUST NOT fall back to '*'
    delete process.env.ALLOWED_ORIGINS;
    process.env.NETLIFY = 'true';
    process.env.NETLIFY_SITE_ID = 'site_cors';
    process.env.NETLIFY_BLOBS_TOKEN = 'tok_cors';
    const prodNoCors = await callHandler(null, { method: 'OPTIONS', rawBody: '', ip: '203.0.13.6', headers: { origin: 'https://any-browser.example' } });
    assert(prodNoCors.statusCode === 403 && prodNoCors.headers['Access-Control-Allow-Origin'] !== '*', 'Production without ALLOWED_ORIGINS rejects unknown browser origin (never *)');
    delete process.env.NETLIFY;
    delete process.env.NETLIFY_SITE_ID;
    delete process.env.NETLIFY_BLOBS_TOKEN;

    // =========================================================================
    // REQUEST VALIDATION (Tests R - V)
    // =========================================================================
    console.log('\n--- REQUEST VALIDATION (TESTS R - V) ---');

    // R: Valid request accepted
    const validReq = await callHandler({ action: 'GET_ROOM', roomCode: authRoom.code }, { ip: '203.0.14.1' });
    assert(validReq.statusCode === 200 && validReq.payload.success, 'TEST R: Valid JSON request accepted');

    // S: Malformed JSON rejected
    const badJson = await callHandler(null, { rawBody: '{invalid-json', ip: '203.0.14.2' });
    assert(badJson.statusCode === 400 && badJson.payload.code === 'MALFORMED_JSON', 'TEST S: Malformed JSON rejected (400)');

    // T: Oversized raw & base64 payloads rejected (413)
    const hugeBody = JSON.stringify({ action: 'GET_ROOM', roomCode: 'A'.repeat(MAX_REQUEST_BODY_BYTES + 100) });
    const tooLarge = await callHandler(null, { rawBody: hugeBody, ip: '203.0.14.3' });
    assert(tooLarge.statusCode === 413 && tooLarge.payload.code === 'PAYLOAD_TOO_LARGE', 'TEST T: Oversized raw payload rejected (413)');

    const hugeB64 = Buffer.alloc(MAX_REQUEST_BODY_BYTES + 64, 'x').toString('base64');
    const tooLargeB64 = await callHandler(null, { rawBody: hugeB64, isBase64Encoded: true, ip: '203.0.14.4' });
    assert(tooLargeB64.statusCode === 413 && tooLargeB64.payload.code === 'PAYLOAD_TOO_LARGE', 'TEST T: Oversized base64 payload rejected (413)');

    // U: Empty body / missing action rejected
    const emptyBody = await callHandler(null, { rawBody: '', ip: '203.0.14.5' });
    assert(emptyBody.statusCode === 400 && emptyBody.payload.code === 'INVALID_PAYLOAD', 'TEST U: Empty body rejected (400)');
    const noAction = await callHandler({ roomCode: authRoom.code }, { ip: '203.0.14.6' });
    assert(noAction.statusCode === 400 && noAction.payload.code === 'INVALID_PAYLOAD', 'TEST U: Missing action rejected (400)');

    // V: Invalid payload shape (JSON array / primitive) rejected
    const arrayShape = await callHandler(['GET_ROOM'], { ip: '203.0.14.7' });
    assert(arrayShape.statusCode === 400 && arrayShape.payload.code === 'INVALID_PAYLOAD', 'TEST V: Array payload rejected (400)');

    // =========================================================================
    // RATE LIMITING (Tests W - Z)
    // =========================================================================
    console.log('\n--- RATE LIMITING (TESTS W - Z) ---');
    InstanceRateLimiter.resetForTest();
    assert(InstanceRateLimiter.isDistributed === false, 'TEST Z: Limiter explicitly reports isDistributed = false (honest single-instance scope)');

    // W & X: Exhaust ROOM_ACCESS limit (20/min) -> 21st returns 429 + Retry-After
    let lastStatus = 200;
    let lastRetryAfter = '';
    for (let i = 0; i < 21; i++) {
      const r = await callHandler(
        { action: 'JOIN_ROOM', roomCode: 'NOPE22', displayName: 'ENUM_BOT', avatarId: 'falcon' },
        { ip: '203.0.15.1' }
      );
      lastStatus = r.statusCode;
      lastRetryAfter = r.headers['Retry-After'] || '';
    }
    assert(lastStatus === 429, 'TEST W: 21st ROOM_ACCESS request returns 429 RATE_LIMITED');
    assert(Number(lastRetryAfter) >= 1, 'TEST X: 429 response includes valid Retry-After header');

    // Y: Different legitimate client IP is unaffected
    const legitClient = await callHandler({ action: 'GET_ROOM', roomCode: authRoom.code }, { ip: '203.0.15.99' });
    assert(legitClient.statusCode === 200 && legitClient.payload.success, 'TEST Y: Legitimate player on another IP is unaffected');

    // Auth-failure penalty bucket blocks repeated unauthorized brute force
    let bruteStatus = 401;
    for (let i = 0; i < 16; i++) {
      const r = await callHandler(
        { action: 'GET_MY_ROLE', roomCode: authRoom.code, playerId: authRoom.host.id, sessionToken: 'wrong' },
        { ip: '203.0.15.50' }
      );
      bruteStatus = r.statusCode;
    }
    assert(bruteStatus === 429, 'Repeated unauthorized attempts trigger 429 brute-force block');

    // Check limiter window reset behavior cleanly
    const t0 = 1_700_000_000_000;
    const key = 'unit-reset-key';
    for (let i = 0; i < 20; i++) {
      InstanceRateLimiter.check(key, 'ROOM_ACCESS', t0);
    }
    const blockedNow = InstanceRateLimiter.check(key, 'ROOM_ACCESS', t0 + 1000);
    const allowedAfter = InstanceRateLimiter.check(key, 'ROOM_ACCESS', t0 + 61_000);
    assert(!blockedNow.allowed && allowedAfter.allowed, 'TEST X: Rate limiter resets properly after window expires');

    console.log('\n================================================================');
    console.log(` P0 FIX 05 REGRESSION SUMMARY: ${passed}/${total} TESTS PASSED`);
    console.log('================================================================\n');
  } finally {
    globalThis.fetch = originalFetch;
    if (origEnv.NETLIFY === undefined) delete process.env.NETLIFY;
    else process.env.NETLIFY = origEnv.NETLIFY;
    if (origEnv.NETLIFY_SITE_ID === undefined) delete process.env.NETLIFY_SITE_ID;
    else process.env.NETLIFY_SITE_ID = origEnv.NETLIFY_SITE_ID;
    if (origEnv.NETLIFY_BLOBS_TOKEN === undefined) delete process.env.NETLIFY_BLOBS_TOKEN;
    else process.env.NETLIFY_BLOBS_TOKEN = origEnv.NETLIFY_BLOBS_TOKEN;
    if (origEnv.ALLOWED_ORIGINS === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = origEnv.ALLOWED_ORIGINS;

    InstanceRateLimiter.resetForTest();
    for (const code of createdRoomCodes) {
      await RoomStorage.deleteRoom(code);
    }
  }
}

runP0Fix05Tests().catch((err) => {
  console.error('P0 Fix 05 test suite failed:', err);
  process.exit(1);
});
