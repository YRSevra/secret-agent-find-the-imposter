# Playgama External Backend Readiness Checklist

**Project:** Secret Agent – Find the Imposter
**Scope:** Pre-submission readiness checklist for the Netlify Functions + Netlify Blobs backend.
**Note:** No production settings were modified when creating this checklist.

Status legend: `[x]` Verified locally in code/tests · `[ ]` Pending production confirmation or Playgama approval

---

## 1. Production API Endpoint
- [x] Single HTTPS RPC endpoint: `POST /.netlify/functions/game` (`OPTIONS` for CORS preflight).
- [x] Playgama build override supported via `VITE_API_ENDPOINT`.
- [x] Strict `16 KiB` pre-JSON-parse body-size limit (`413 PAYLOAD_TOO_LARGE`).
- [x] Safe malformed JSON & payload-shape validation (`400 MALFORMED_JSON` / `INVALID_PAYLOAD`).
- [ ] Playgama written approval received for `https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game`.
- [ ] Playgama ZIP rebuilt with `VITE_API_ENDPOINT` set to the approved production HTTPS URL.

## 2. CORS Allowlist
- [x] Hardened allowlist via `ALLOWED_ORIGINS` env var (comma-separated, trimmed, lowercased).
- [x] Exact origin echoed with `Vary: Origin` (never wildcard `*`).
- [x] Disallowed browser origins return `403`.
- [x] Production fails closed when `ALLOWED_ORIGINS` is unset.
- [ ] Confirm exact Playgama Sandbox / production / partner portal `Origin` URL(s).
- [ ] Configure `ALLOWED_ORIGINS` in Netlify Production environment variables (keep standalone origin included).
- [ ] Verify preflight `OPTIONS` + `POST` from inside the actual Playgama iframe.

## 3. Authentication & Privacy
- [x] Random `playerId` + cryptographic `sessionToken` per room seat.
- [x] Constant-time token verification (`tokensMatch()` / `timingSafeEqual`) across protected reads and mutations.
- [x] Role-based access (`HOST_ONLY`, Imposter-only `SUBMIT_DUEL_GUESS`).
- [x] Public `GET_ROOM` strips `playerRoles`, `imposterPlayerId`, `secretWord`, `privateVotes`, and `sessionToken`.
- [x] `GET_VOTING` strips individual `votes` prior to reveal.
- [x] Session tokens never passed to Playgama Bridge.
- [x] In-memory session fallback when `localStorage` throws inside sandboxed iframes.
- [ ] Confirm with Playgama whether ephemeral room session token may use `localStorage` or must migrate to `bridge.storage`.

## 4. Rate Limiting
- [x] Per-category fixed-window limiter implemented (`ROOM_ACCESS` 20/min, `READ_STATUS` 240/min, `GAMEPLAY_ACTION` 120/min, `AUTH_FAILURE` 15/min) returning `429` + `Retry-After`.
- [x] Client key derived via truncated SHA-256 hash (no raw IP retained).
- [ ] Acknowledge limitation: current `InstanceRateLimiter` is **per-instance in-memory only** (`isDistributed = false`).
- [ ] Evaluate distributed rate limiting (e.g., Netlify Edge rate-limit rules or Upstash Redis) **before** scaling to high public portal traffic (requires cost approval).

## 5. Netlify Blobs Availability
- [x] Origin API configuration supported (`NETLIFY_SITE_ID` + `NETLIFY_BLOBS_TOKEN`, bypassing edge caching).
- [x] Errors classified cleanly: `404 ROOM_NOT_FOUND` vs. `503 STORAGE_UNAVAILABLE` vs. `503 STORAGE_CONFIG_ERROR`.
- [x] Production never falls back to local disk storage.
- [ ] Confirm `NETLIFY_SITE_ID` and `NETLIFY_BLOBS_TOKEN` are set and valid in Netlify production dashboard.
- [ ] Verify token rotation schedule and Blobs quota/usage headroom for portal traffic spikes.

## 6. Error Handling & Resilience
- [x] Unhandled errors return sanitized JSON without stack traces, secrets, or tokens.
- [x] Frontend polling guards against overlapping calls, unmount updates, stale responses, and transient failures (`Voting`, `Discussion`, `DuelGuess`, `RoundSummary`, `RematchLobby`).
- [x] Clipboard copy guarded for restricted iframes without `clipboard-write` permission.
- [x] Complete `try/catch/finally` loading-state recovery and retry UI.

## 7. Availability & Latency Monitoring
- [ ] Verify Netlify Functions execution logs and `5xx` / `503` / `429` alert thresholds.
- [ ] Measure real production p95 latency for `GET_ROOM`, `GET_DISCUSSION`, `GET_VOTING`, and `SUBMIT_VOTE` (note: `RoomStorage.saveRoom` currently makes up to 6 Blobs HTTP round trips per write).
- [ ] Add an uptime monitor against a lightweight non-mutating check (avoid hammering room-creation endpoints).
- [ ] Confirm Netlify Function cold-start behavior stays comfortably within frontend polling expectations.

## 8. Multiplayer Concurrency
- [x] Optimistic concurrency (`expectedVersion` ETag/version CAS) with bounded 3-attempt retries on joins, readiness, discussion, voting, Duel Guess, scoring, rematch, and departure.
- [x] Active-game departure cleanup prevents stuck turns/ballots/1-player Duels.
- [x] Idempotent scoring (`applyRoundScoring`) and rematch request handling.
- [ ] Run real multi-device, cross-network latency testing against the deployed environment once approved.

## 9. Deployment & Rollback
- [x] Standalone Netlify build (`npm run build`) and Playgama ZIP build (`npm run package:playgama`) are fully decoupled.
- [x] All 18 unit/contract suites (763 assertions in P0 FIX 10) + 18 Playwright E2E scenarios + lint + build verified locally.
- [ ] Commit reviewed changes to a clean release branch/PR before production deploy (pending user approval).
- [ ] Document rollback target (current `HEAD` commit `b0481d4` / previous Netlify deploy) before updating production.
- [ ] Keep `releases/secret-agent-playgama.zip` versioned separately per upload; retain previous working ZIP for instant rollback.
- [ ] Keep `liveAdsEnabled = false` until Playgama approves monetization and official ad placement IDs are configured.
