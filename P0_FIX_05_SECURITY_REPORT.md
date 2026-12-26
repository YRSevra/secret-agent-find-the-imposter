# P0 FIX 05 — Backend & Infrastructure Hardening Security Report

> **Scope:** Local backend and infrastructure hardening only. No commits, pushes, deployments, paid services, or Netlify environment variable changes were made. Local tests do not verify live Netlify production infrastructure.

## 1. Files Modified & Created

- **New:**
  - `src/server/rateLimiter.ts` — Best-effort per-instance fixed-window rate limiter (`isDistributed: false`)
  - `src/server/p0Fix05Test.ts` — Security regression suite (Tests A–Z)
  - `P0_FIX_05_SECURITY_REPORT.md` — This report
- **Modified (P0 FIX 05):**
  - `netlify/functions/game.ts` — `ALLOWED_ORIGINS` CORS allowlist, `16 KiB` pre-parse body-size guard (raw + base64), payload shape validation, `InstanceRateLimiter` integration, `401/403/413/429/503` status mapping
  - `src/server/storage.ts` — `StorageUnavailableError` class, `isValidStoredRoom()` structural check, non-silent Blobs error propagation, missing-ETag CAS guard, `deleteRoom` non-fallthrough when Blobs is configured
  - `src/server/roomManager.ts` — `tokensMatch()` in `setReady`, `startGame`, `leaveRoom`; `StorageUnavailableError` catch mapping to `503`
  - `src/server/discussionManager.ts` — `tokensMatch()` in `startDiscussion`, `submitQuestion`, `submitAnswer`, `sendChatMessage`
  - `src/server/votingManager.ts` — `tokensMatch()` in `startVoting`, `submitVote`, `closeVoting`
  - `src/server/scoreManager.ts` — `tokensMatch()` in `applyRoundScoring`, `startNextRound`, `completeMatch`
  - `src/server/finalResultsManager.ts` — `tokensMatch()` in `getPlayerStatistics`
  - `src/server/rematchManager.ts` — `tokensMatch()` in `requestRematch`, `getRematchStatus`, `respondRematch`, `startRematch`, `cancelRematch`, `transferHost`, `closeRoom`; clean `401` vs `403 HOST_ONLY` split on `transferHost` & `closeRoom`
  - `src/server/storageFixTest.ts` — Updated Test 2 (expects `STORAGE_CONFIG_ERROR` throw instead of silent `null`) and Test 4 (verifies allowlisted CORS origin + `Vary: Origin`, no wildcard `*`)
  - `package.json` — Added `test:p0fix05` to `scripts.test`

## 2. Mutation Handlers Audited

All remaining direct `===`/`!==` comparisons on `sessionToken` across server code were replaced with `typeof payload.sessionToken !== 'string' || !tokensMatch(...)`:
- `RoomManager`: `setReady`, `startGame`, `leaveRoom` (`getMyRole` already migrated in P0 FIX 03)
- `DiscussionManager`: `startDiscussion`, `submitQuestion`, `submitAnswer`, `sendChatMessage` (`getDiscussion` in P0 FIX 04)
- `VotingManager`: `startVoting`, `submitVote`, `closeVoting` (`getVoting` in P0 FIX 04)
- `ScoreManager`: `applyRoundScoring`, `startNextRound`, `completeMatch` (`getMatch`, `getScoreboard` in P0 FIX 04)
- `FinalResultsManager`: `getPlayerStatistics` (`getFinalResults`, `getMatchHistory` in P0 FIX 04)
- `RematchManager`: `requestRematch`, `getRematchStatus`, `respondRematch`, `startRematch`, `cancelRematch`, `transferHost`, `closeRoom` (`expireRoom` in P0 FIX 04)
- `DuelManager` already used `crypto.timingSafeEqual`.
- Genuinely public actions remain accessible without auth: `CREATE_ROOM`, `JOIN_ROOM`, `GET_ROOM` (sanitized).

## 3. Authentication Changes

- Zero raw `sessionToken` string equality comparisons remain in `src/server/` (verified via `grep`).
- Non-string tokens are safely rejected before calling `Buffer.from(...)`.
- `transferHost` and `closeRoom` now return `401 UNAUTHORIZED` for invalid credentials and `403 HOST_ONLY` for authenticated non-hosts.
- `setReady` returns `401 UNAUTHORIZED` for unregistered player IDs (avoiding player-ID enumeration oracle).

## 4. Storage Error Handling Changes

- Added `StorageUnavailableError` (`STORAGE_UNAVAILABLE` | `STORAGE_CONFIG_ERROR`).
- `RoomStorage.getRoom` returns `{ room: null }` **only** when the room genuinely does not exist. Blobs failures, missing production credentials, corrupted local store JSON, and malformed room objects all throw `StorageUnavailableError`, mapped to HTTP `503` by `RoomManager.handleRequest` and `game.ts`.
- `RoomStorage.saveRoom` rejects missing ETags during CAS updates instead of silently performing unconditional overwrites, and never returns raw internal error messages or credentials to clients.
- `RoomStorage.deleteRoom` no longer falls through to local disk when Netlify Blobs is configured.
- Console logs record only the key and error class name (`err.name`) — never tokens, room bodies, or secret words.

## 5. CORS Policy & Configuration

- Reads comma-separated origins from `process.env.ALLOWED_ORIGINS` (case-insensitive, trailing slashes stripped).
- Always sets `Vary: Origin`.
- Echoes the matching request origin in `Access-Control-Allow-Origin` only when allowlisted.
- Rejects disallowed browser `Origin` headers with HTTP `403 ORIGIN_FORBIDDEN` on both `POST` and `OPTIONS`.
- Allows requests without an `Origin` header (same-origin/non-browser/server-to-server) without setting `Access-Control-Allow-Origin`.
- **Never falls back to `*` in production.** When `ALLOWED_ORIGINS` is unset in non-production, allows only explicit localhost/127.0.0.1 dev ports (`5173`, `4173`, `8888`). When unset in production, rejects all cross-origin browser requests with `403`.

## 6. Request Body-Size Limit

- **`MAX_REQUEST_BODY_BYTES = 16384` (16 KiB)**, enforced **before** `JSON.parse` for both UTF-8 and base64-encoded bodies (`MAX_BASE64_BODY_CHARS` checked before decoding).
- **Reasoning:** Legitimate game payloads (300-char answer/chat + metadata/token) are under 1 KiB. 16 KiB provides >15× headroom for Unicode JSON while blocking oversized payload attacks.
- Rejects oversized payloads with `413 PAYLOAD_TOO_LARGE`, malformed JSON with `400 MALFORMED_JSON`, and empty/non-object/missing-`action` bodies with `400 INVALID_PAYLOAD`. Never logs raw request bodies.

## 7. Rate-Limiting Architecture & Guarantees

- **Implementation:** `InstanceRateLimiter` (`src/server/rateLimiter.ts`) — fixed-window in-memory Map keyed by SHA-256 hash of client IP (no raw IP retained) + category, capped at 1,000 buckets with expiration pruning.
- **Categories (per 60s window):**
  - `ROOM_ACCESS` (`CREATE_ROOM`, `JOIN_ROOM`): **20 / min**
  - `READ_STATUS` (all `GET_*` endpoints): **240 / min** (calibrated for 8 players on shared Wi-Fi)
  - `GAMEPLAY_ACTION` (mutations): **120 / min** (calibrated for 8 players on shared Wi-Fi)
  - `AUTH_FAILURE` (`401`/`403` penalty bucket): **15 / min**
- Returns HTTP `429 RATE_LIMITED` with `Retry-After` (seconds) and `X-RateLimit-Scope: instance`.
- **Explicit limitation (verified honesty):** `InstanceRateLimiter.isDistributed === false`. It protects **per warm runtime instance only** and does **not** enforce globally distributed limits across multiple cold-started Netlify Function instances. True distributed limiting requires an external atomic store (e.g., Upstash Redis or Netlify Edge rate-limiting rules).

## 8. Test Results

- **`npm run lint`:** PASS (0 errors, 0 warnings)
- **`npm run build`:** PASS (`tsc -b && vite build`, 5.21s)
- **`npm test`:** PASS — **15 suites, 672 assertions:**
  - `test:storage`: 4/4
  - `test:phase3`: 16/16
  - `test:phase4`: 20/20
  - `test:phase5`: 22/22
  - `test:phase6`: 86/86
  - `test:phase7`: 61/61
  - `test:phase8`: 60/60
  - `test:phase9`: 62/62
  - `test:phase10`: 52/52
  - `test:phase11`: 47/47
  - `test:p0fix01`: 49/49
  - `test:p0fix02`: 84/84
  - `test:p0fix03`: 29/29
  - `test:p0fix04`: 38/38
  - `test:p0fix05`: 42/42

## 9. Remaining Production Risks

1. **No distributed rate limiter:** Multi-instance Netlify Functions can bypass per-instance limits. Consider Netlify Edge rate-limiting or Upstash Redis when traffic scales.
2. **`GET_ROOM` remains intentionally unauthenticated** for lobby lookup (returns sanitized public room metadata only).
3. **Production Netlify env vars not checked/verified live** (no access performed).
4. **No real multi-browser E2E test suite yet** (Playwright) against live HTTP/Netlify Dev/Blobs.
5. **Remaining UI/UX items from Phase 1 audit:** `Discussion.tsx` polling `getDiscussion`, `RoundSummary.tsx`/`RematchLobby.tsx` loading error exits, undefined Tailwind `agency-danger`/animation utilities, HTML double-escaping in `DiscussionManager.sanitizeText`, Playgama Bridge readiness.

## 10. Required Netlify Environment Variables (Configure Later in Dashboard)

- `NETLIFY_SITE_ID` — Target Netlify site ID (for origin-backed Netlify Blobs API access)
- `NETLIFY_BLOBS_TOKEN` — Netlify Personal Access Token with Blobs read/write scope
- `ALLOWED_ORIGINS` — Comma-separated allowlist of permitted browser origins. Format example (do not use literally):
  ```text
  ALLOWED_ORIGINS=https://example.com,https://another-example.com
  ```
