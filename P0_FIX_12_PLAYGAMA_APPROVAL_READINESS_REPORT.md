# P0 FIX 12 — Playgama External Backend Approval Readiness Report

**Project:** Secret Agent – Find the Imposter
**Repository:** `/Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME`
**Date:** 2026-12-26
**Git HEAD:** `b0481d4` (branch `main`, zero commits/pushes/deploys/uploads/support submissions made)
**Source Code Modifications in This Phase:** **None** (documentation & readiness package only)

---

## 1. Purpose & Status

This package prepares everything required to request **written Playgama approval** for Secret Agent's dedicated server-authoritative multiplayer backend before uploading `releases/secret-agent-playgama.zip` for Qualification.

> **Approval status:** **NOT YET REQUESTED / NOT GRANTED.** Do not assume Playgama permits external API requests until written confirmation is received.

---

## 2. Verified Backend Integration Audit

### Endpoint Structure & URL Pattern
- **Frontend transport:** Single RPC-style helper `GameApiService.request()` in [src/services/gameApi.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/services/gameApi.ts).
- **Default API endpoint:** Relative path `/.netlify/functions/game`.
- **Playgama override:** `VITE_API_ENDPOINT` (optional Vite env variable, verified present in [gameApi.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/services/gameApi.ts#L22-L24) and typed via [vite-env.d.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/vite-env.d.ts)).
  - **Supports Playgama hosting:** **Yes technically** — building with `VITE_API_ENDPOINT=https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game` routes all 36 actions to the existing HTTPS endpoint without changing backend code.
  - **Qualification caveat:** Technical support does **not** bypass Playgama/portal CSP restrictions if external HTTPS origins are blocked.
- **HTTP methods:** `POST` (all gameplay actions) and `OPTIONS` (CORS preflight).
- **Request headers:** `Content-Type: application/json` (`Access-Control-Allow-Headers: Content-Type, Authorization`).
- **Max payload size:** `16 KiB` (`16 * 1024` bytes, checked pre-JSON-parse for raw and base64-encoded bodies in [netlify/functions/game.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/netlify/functions/game.ts#L16-L135)).

### All 36 Backend Actions (Verified in [src/server/roomManager.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/server/roomManager.ts#L37-L107))
| Category | Actions | Auth Policy |
|---|---|---|
| Public discovery & entry | `CREATE_ROOM`, `JOIN_ROOM`, `GET_ROOM` | Public (`GET_ROOM` sanitized — zero roles/secret word/votes/tokens) |
| Lobby & role recovery | `LEAVE_ROOM`, `SET_READY`, `START_GAME`, `GET_MY_ROLE` | Session token (`START_GAME` host-only) |
| Discussion arena | `START_DISCUSSION`, `SUBMIT_QUESTION`, `SUBMIT_ANSWER`, `SEND_CHAT_MESSAGE`, `GET_DISCUSSION` | Session token (`START_DISCUSSION` host-only) |
| Duel Mode (2P) | `START_DUEL_GUESS`, `GET_DUEL_GUESS`, `SUBMIT_DUEL_GUESS` | Session token (`START_DUEL_GUESS` host-only; `SUBMIT_DUEL_GUESS` Imposter-only) |
| Classic Voting (3–8P) | `START_VOTING`, `SUBMIT_VOTE`, `GET_VOTING`, `CLOSE_VOTING` | Session token (`START_VOTING`/`CLOSE_VOTING` host-only) |
| Match & scoring | `GET_MATCH`, `GET_SCOREBOARD`, `APPLY_ROUND_SCORING`, `START_NEXT_ROUND`, `COMPLETE_MATCH` | Session token (`START_NEXT_ROUND` host-only) |
| Results & history | `GET_FINAL_RESULTS`, `GET_PLAYER_STATISTICS`, `GET_MATCH_HISTORY`, `GET_MATCH_ARCHIVE` | Session token |
| Rematch & lifecycle | `REQUEST_REMATCH`, `GET_REMATCH_STATUS`, `RESPOND_REMATCH`, `START_REMATCH`, `CANCEL_REMATCH`, `TRANSFER_HOST`, `CLOSE_ROOM`, `EXPIRE_ROOM` | Session token (request/start/cancel/transfer/close/expire host-only) |

### Authentication & Privacy Model
- Per-player random `playerId` + cryptographic `sessionToken` stored client-side in `localStorage` (`secret_agent_session`) with **in-memory fallback** for restricted iframes.
- Constant-time verification using `tokensMatch()` across protected reads and mutations.
- No user accounts, passwords, emails, or personal identifiers collected.
- Session tokens are **never** exposed to Playgama Bridge (`playgamaBridge.ts` is strictly isolated).
- Private roles (`playerRoles`, `imposterPlayerId`), `secretWord`, and `privateVotes` never appear in public `GET_ROOM` or premature `GET_VOTING` responses.

### CORS & `ALLOWED_ORIGINS` Configuration
- Verified in [netlify/functions/game.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/netlify/functions/game.ts#L28-L90):
  - Reads comma-separated `ALLOWED_ORIGINS` environment variable (trimmed, lowercased, trailing slash stripped).
  - Echoes exact matching `Origin` with `Vary: Origin` — **never returns wildcard `*`**.
  - Disallowed browser origins receive **`403`**.
  - `OPTIONS` preflight returns `204` for allowed origins, `403` for disallowed origins.
  - Non-production fallback allows only `localhost`/`127.0.0.1` on ports `5173`, `4173`, `8888`.
  - Production **without** `ALLOWED_ORIGINS` rejects all cross-origin browser requests (fail-closed).

### Rate Limiting (Honest Scope)
- Verified in [src/server/rateLimiter.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/server/rateLimiter.ts):
  - `ROOM_ACCESS` (`CREATE_ROOM`, `JOIN_ROOM`): **20 req / 60s** per hashed client key.
  - `READ_STATUS` (`GET_*`): **240 req / 60s** per hashed client key.
  - `GAMEPLAY_ACTION` (mutations): **120 req / 60s** per hashed client key.
  - `AUTH_FAILURE` (`401`/`403`): **15 req / 60s** per hashed client key.
  - Raw IP is SHA-256 hashed and truncated (`16` hex chars); never persisted to Blobs.
  - **Known limitation:** `InstanceRateLimiter.isDistributed === false` (in-memory per warm serverless instance, **not** globally distributed).

### Netlify Blobs Dependency
- Used strictly **internally** on the server inside [src/server/storage.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/server/storage.ts) via origin API (`NETLIFY_SITE_ID` + `NETLIFY_BLOBS_TOKEN` — values never inspected or printed).
- Clients **never** talk directly to Netlify Blobs or receive Blobs tokens.
- Optimistic concurrency uses ETag / version CAS retries.
- Missing rooms return `404 ROOM_NOT_FOUND`; storage outages return `503 STORAGE_UNAVAILABLE`; missing prod credentials return `503 STORAGE_CONFIG_ERROR`.

### Complete Inventory of External Requests During Gameplay
- **Zero** external analytics (no GA4, Sentry, etc.).
- **Zero** external fonts, images, icons, or CDN scripts inside the Playgama archive (`playgama-bridge.js` is bundled locally via `mode: 'local'`).
- **Only** external request if approved: `POST https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game` (HTTPS JSON RPC, every ~2s during active rooms).
- Live ads: **Disabled** (`liveAdsEnabled = false`).

---

## 3. Verified Facts vs. Unanswered Questions

### Verified Facts (from source code & official SDK/docs)
1. The existing backend is HTTPS-only, server-authoritative, hardened (P0 FIX 01–08.1), and supports 2P Duel + 3–8P Classic.
2. `VITE_API_ENDPOINT` override exists and produces a single-origin Playgama ZIP (225.58 KB) with `index.html`, `./playgama-bridge.js`, and `./playgama-bridge-config.json` at root.
3. `@playgama/bridge@2.5.3` `bridge.multiplayer` uses `/api/bridge/v1/relay` (client-host authoritative relay with no custom server code), which **cannot** protect secret words, hidden roles, or ballots from a malicious Host.
4. No personal data, accounts, cookies, analytics, or live ads are used.

### Unanswered Questions (Require Playgama Written Confirmation)
1. Are external HTTPS API requests allowed during Playgama Qualification?
2. Can our game use our dedicated Netlify Functions backend (`https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game`)?
3. May the backend use Netlify Blobs internally (never called by clients)?
4. Which exact hosting/iframe `Origin` domain(s) must be added to `ALLOWED_ORIGINS`, and do downstream partner portals enforce CSP `connect-src` blocking external APIs?
5. Is there a formal exception path for server-authoritative social deduction games?
6. Will the same approved backend be permitted for both Qualification and public release across all partner portals (or only selected portals)?
7. Are any additional security, privacy, SLA, or `bridge.storage` (for ephemeral room session tokens) requirements enforced?

---

## 4. Safe Fallback Plan (If Playgama Denies External API Requests)

1. **Preserve the standalone online game:** Keep `https://secret-agent-find-the-imposter.netlify.app/` unchanged with its full hardened server-authoritative multiplayer backend.
2. **Do NOT replace online multiplayer with an insecure host-authoritative relay:** Never silently downgrade secret-word privacy or vote integrity on `bridge.multiplayer`.
3. **Single-device Pass-and-Play feasibility (Contingency):**
   - Technically **feasible in ~2–4 days** with **zero external network requests** and **100% Qualification compliance**.
   - Reuses existing React UI (`RoleReveal`, `Discussion`, `DuelGuess`, `Voting`, `RoundSummary`, `FinalLeaderboard`) driven by an in-memory local state engine + privacy handoff cover screen ("Pass device to Player X — tap to reveal role").
   - Keeps Classic Mode (3–8P) and Duel Mode (2P) rules/scoring identical.
   - **Not started** — requires explicit product approval and a separate implementation plan before any code changes.

---

## 5. Companion Deliverables Created

- [PLAYGAMA_SUPPORT_REQUEST.md](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/PLAYGAMA_SUPPORT_REQUEST.md) — Ready-to-send technical support request email/ticket for Playgama.
- [PLAYGAMA_BACKEND_READINESS_CHECKLIST.md](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/PLAYGAMA_BACKEND_READINESS_CHECKLIST.md) — Pre-launch checklist covering endpoint, CORS, auth, rate limiting, Netlify Blobs, errors, monitoring, concurrency, and rollback.

---

## 6. Exact Action Required from You

1. Review [PLAYGAMA_SUPPORT_REQUEST.md](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/PLAYGAMA_SUPPORT_REQUEST.md) and send it to Playgama Developer Support / your Playgama onboarding contact (attach **no** secrets, tokens, or `.env` values).
2. Wait for Playgama's written answers to Questions 1–7 (especially allowed `Origin` domain(s) and `bridge.storage` policy for ephemeral session tokens).
3. Once Playgama replies, decide whether to proceed with **Option A (rebuild Playgama ZIP with `VITE_API_ENDPOINT` + configure `ALLOWED_ORIGINS`)** or **Option B (separate approved Pass-and-Play implementation plan)**.

**Stopped after P0 FIX 12. No source edits, commits, pushes, deploys, uploads, or external support submissions were made.**
