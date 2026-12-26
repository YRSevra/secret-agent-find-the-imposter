# P0 FIX 13 — Netlify Blobs Configuration Diagnosis & Safe Local Repair Report

**Project:** Secret Agent – Find the Imposter
**Repository:** `/Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME`
**Date:** 2026-12-26
**Git HEAD:** `b0481d4` (branch `main`, unchanged)

---

## 1. Exact Root Cause

The production error:
> *"Agency production cloud storage is unconfigured. Netlify Site ID (NETLIFY_SITE_ID) and Personal Access Token (NETLIFY_BLOBS_TOKEN) must be configured in Netlify environment variables."*

is emitted **exclusively** by the guard in [netlify/functions/game.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/netlify/functions/game.ts#L196-L210) when `isProductionEnvironment()` is `true` AND `isNetlifyBlobsAvailable()` is `false`.

That proves mathematically:
1. It is **not** a Netlify Blobs permission error, invalid token error, ETag error, or SDK runtime crash (any of those would pass the guard and return `503 STORAGE_UNAVAILABLE: "Cloud storage is temporarily unavailable. Please retry."`).
2. At **runtime inside the deployed Netlify Function**, either `process.env.NETLIFY_SITE_ID` (fallback `SITE_ID`) or `process.env.NETLIFY_BLOBS_TOKEN` (fallback `NETLIFY_AUTH_TOKEN`) — or both — evaluated to empty/undefined.
3. **Why both variables appear in your Netlify dashboard yet are missing at runtime (most likely causes in order):**
   - **Scope missing `Functions`:** In Netlify's UI, environment variables have separate scopes (*Builds*, *Functions*, *Runtime*, *Post processing*). If `Functions` is unchecked, the variable is listed in the dashboard and available during `vite build`, **but undefined inside `netlify/functions/game.ts`**.
   - **Deploy context mismatch or no redeploy:** Netlify Functions receive environment variables bound at **deploy time**. Variables added/changed after the last deploy (or enabled only for *Deploy Previews* / *Branch deploys* / *Local development* instead of *Production*) are absent until the next Production deploy runs.
   - **Wrong scope level or subtle typo/whitespace:** Variables set only on another site, or containing trailing spaces/newlines (now handled safely by `.trim()` locally).
4. **Why the code requires these two manual variables (`b0481d4` design):**
   - Verified in `node_modules/@netlify/blobs/dist/chunk-SQCJ2S3G.js` and `git show b0481d4`: the earlier `connectLambda(event)` path used automatic Blobs context, which throws `BlobsConsistencyError` if `uncachedEdgeURL` is missing for strong-consistency reads.
   - Commit `b0481d4` intentionally removed `connectLambda(event)` and switched to explicit **origin API access** (`getStore({ name, siteID, token })` → `https://api.netlify.com/api/v1/blobs`) for strong consistency and ETag CAS. We did **not** re-add a silent `connectLambda` fallback because that would risk reintroducing stale edge reads across concurrent multiplayer instances and break `storageFixTest.ts` Test 2.

---

## 2. Files Modified Locally (Minimal Safe Hardening)

No fake workaround or insecure fallback was introduced. Three minimal local improvements were applied:
- [src/server/storage.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/server/storage.ts)
  - Added `getNetlifyBlobsCredentials()` to `.trim()` `NETLIFY_SITE_ID`/`SITE_ID`, `NETLIFY_BLOBS_TOKEN`/`NETLIFY_AUTH_TOKEN`, and `NETLIFY_API_URL` (prevents copy-paste whitespace/newlines from breaking auth or silently passing truthiness checks).
  - Added `getMissingNetlifyBlobsConfig(): string[]` returning **only missing variable names** (never values).
- [netlify/functions/game.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/netlify/functions/game.ts)
  - Updated the `[CRITICAL]` server log to print the **exact missing variable names** in the `Functions` runtime (never values, and client response remains sanitized).
- [src/server/storageFixTest.ts](file:///Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME/src/server/storageFixTest.ts)
  - Added assertions verifying `getMissingNetlifyBlobsConfig()` output and rejecting whitespace-only credential values.

*(Preserved all ETag/CAS checks, `StorageUnavailableError` behavior, isolated local E2E storage via `LOCAL_STORE_FILE`, and zero local-storage fallback in production.)*

---

## 3. Manual Netlify Dashboard Changes Required

**Yes — manual verification in the Netlify dashboard is required** because this error occurs when one or both variables are absent from the live `Functions` runtime.

### Safe Step-by-Step Checklist (Do NOT Paste or Expose Any Values)
1. Open your site in Netlify (`secret-agent-find-the-imposter`) → **Project configuration → Environment variables**.
2. Click **`NETLIFY_SITE_ID`** → **Options → Edit**:
   - Confirm **Contains secret values** is configured appropriately (no need to reveal it).
   - Under **Scopes**, verify **Specific scopes** includes **`Functions`** (or **All scopes** is selected).
   - Under **Deploy contexts**, verify **`Production`** (or **All deploy contexts**) is checked.
   - Verify the value matches your **Project ID / Site ID** from *Project configuration → General → Project information* (UUID format, **not** the site name or `.netlify.app` URL).
3. Click **`NETLIFY_BLOBS_TOKEN`** → **Options → Edit**:
   - Under **Scopes**, verify **`Functions`** (or **All scopes**) is checked.
   - Under **Deploy contexts**, verify **`Production`** (or **All deploy contexts**) is checked.
   - Confirm the variable name is spelled exactly `NETLIFY_BLOBS_TOKEN` with no extra characters.
   - *(Note: Once you deploy, if the error changes from `STORAGE_CONFIG_ERROR` to `STORAGE_UNAVAILABLE`, that means both variables ARE visible at runtime and you should inspect whether the PAT is expired or lacks access to this site.)*
4. **Also remember `ALLOWED_ORIGINS` (from P0 FIX 05):**
   - Set `ALLOWED_ORIGINS=https://secret-agent-find-the-imposter.netlify.app` (scoped to **`Functions`**, context **`Production`**) **before** deploying the P0 FIX 01–13 code — otherwise production CORS fails closed and blocks browser API requests.
5. **Trigger a fresh Production deploy** (*Deploys → Trigger deploy*) **after** saving scope/context changes (only when you are ready and explicitly approve deploying!).

---

## 4. P0 Fix 01–12 Change Audit

Verified present and intact in the local working tree:
- **P0 FIX 01:** `Voting.tsx` polls `getVoting`; `ScoreManager.applyRoundScoring` requires `COMPLETED` voting status.
- **P0 FIX 02:** `src/server/duelManager.ts` + `src/pages/DuelGuess.tsx` (2P Duel Mode).
- **P0 FIX 03:** `GET_MY_ROLE` recovery across active phases in `roomManager.ts`.
- **P0 FIX 04:** Auth guards on reads + `roundResult.votes` stripped from public payloads (`security.ts`).
- **P0 FIX 05:** `tokensMatch()` across mutations, `StorageUnavailableError`/`503`, `ALLOWED_ORIGINS` CORS, 16 KiB body cap, `InstanceRateLimiter`.
- **P0 FIX 06:** `Discussion.tsx` polls `getDiscussion`, loading/retry recovery in `RoundSummary.tsx` & `RematchLobby.tsx`.
- **P0 FIX 07:** Playwright config (`playwright.config.ts`) + 5 E2E specs in `e2e/` using isolated `.netlify/e2e-rooms.json`.
- **P0 FIX 08 / 08.1:** Active-game departure cleanup, rematch decline/cancel/expiry, Tailwind utilities, plain-text `sanitizeText`, updated `HowToPlay.tsx`, 5 responsive viewports.
- **P0 FIX 09:** `@playgama/bridge@2.5.3` + `src/services/playgamaBridge.ts` + `src/App.tsx` init/game_ready + `p0Fix09Test.ts`.
- **P0 FIX 10:** `vite.playgama.config.ts`, `playgama/playgama-bridge-config.json`, `scripts/package-playgama.mjs`, `HashRouter` switch, `VITE_API_ENDPOINT`, in-memory session fallback, clipboard fallback, `src/vite-env.d.ts`.
- **P0 FIX 11 & 12:** `P0_FIX_11_MULTIPLAYER_ARCHITECTURE_REPORT.md`, `P0_FIX_12_PLAYGAMA_APPROVAL_READINESS_REPORT.md`, `PLAYGAMA_SUPPORT_REQUEST.md`, `PLAYGAMA_BACKEND_READINESS_CHECKLIST.md`.

---

## 5. Verification Results (Local Isolated Only — Zero Production Requests)

| Check | Result | Exact Counts |
|---|---|---|
| `npm test` (18 suites) | **PASS** | **763/763** summary-reported assertions |
| `npm run test:e2e` (Chromium) | **PASS** | **18 passed, 0 failed, 0 skipped** (4.9m) |
| `npm run lint` (`eslint .`) | **PASS** | 0 errors, 0 warnings |
| `npm run build` (`tsc -b && vite build`) | **PASS** | `dist/assets/index-B5B0K4uJ.js` 422.22 kB / 104.79 kB gzip; `index-DWpzo1Gp.css` 46.97 kB / 8.35 kB gzip |
| `npm run package:playgama` | **PASS** | `releases/secret-agent-playgama.zip` **225.58 KB** (863.92 KB unpacked), `unzip -t` OK, root `index.html` |
| `git diff --check` | **PASS** | Clean |

Exact per-suite unit counts:
- `test:storage` 4/4 (now includes missing-name diagnostic & whitespace-only rejection assertions)
- `test:phase3` 16/16, `test:phase4` 20/20, `test:phase5` 22/22, `test:phase6` 87/87, `test:phase7` 61/61, `test:phase8` 60/60, `test:phase9` 62/62, `test:phase10` 52/52, `test:phase11` 47/47
- `test:p0fix01` 49/49, `test:p0fix02` 84/84, `test:p0fix03` 29/29, `test:p0fix04` 38/38, `test:p0fix05` 42/42, `test:p0fix06` 25/25, `test:p0fix08` 37/37, `test:p0fix09` 28/28

Cleanup: `.netlify/e2e-rooms.json` removed; `test-results/.last-run.json` reports `{"status":"passed","failedTests":[]}`.

---

## 6. Remaining Blockers

1. **Netlify Production dashboard scopes & redeploy:** Confirm `NETLIFY_SITE_ID`, `NETLIFY_BLOBS_TOKEN`, and `ALLOWED_ORIGINS` are scoped to **`Functions`** + **`Production`**, then redeploy once approved.
2. **Release readiness:** All P0 FIX 01–13 changes remain uncommitted locally on top of `b0481d4` until you approve committing, pushing, and deploying.
3. **Playgama approval:** Written reply to `PLAYGAMA_SUPPORT_REQUEST.md` is still pending before uploading `releases/secret-agent-playgama.zip`.
4. **Known architecture limits:** `InstanceRateLimiter` is per-instance only (`isDistributed: false`), and physical mobile / cross-browser / live Netlify Blobs checks have not yet been run.

---

## 7. Git Status & Current HEAD

- **HEAD:** `b0481d4 (HEAD -> main, origin/main) Configure Netlify Blobs origin API access with strong consistency and ETag CAS`
- **Commits created:** None
- **Modified tracked files:** 34 (all P0 FIX 01–13 changes including `src/server/storage.ts`, `netlify/functions/game.ts`, `src/server/storageFixTest.ts`)
- **Untracked new files/dirs:** `P0_FIX_05..13` reports, `PLAYGAMA_SUPPORT_REQUEST.md`, `PLAYGAMA_BACKEND_READINESS_CHECKLIST.md`, `e2e/`, `playgama/`, `playwright.config.ts`, `scripts/`, `src/pages/DuelGuess.tsx`, `src/server/{duelManager,rateLimiter,p0Fix01Test..p0Fix09Test}.ts`, `src/services/playgamaBridge.ts`, `src/vite-env.d.ts`, `vite.playgama.config.ts`.

---

## 8. Safety Confirmation

Confirmed:
- **No** push to GitHub occurred.
- **No** deployment to Netlify occurred.
- **No** production environment variables were viewed or modified.
- **No** secret or token values were printed, logged, or generated.
- **No** production requests or Playgama uploads occurred.

---

## 9. Follow-Up Diagnosis (After Confirming "All scopes" + "Same value in all deploy contexts")

You confirmed in the Netlify dashboard that both `NETLIFY_BLOBS_TOKEN` and `NETLIFY_SITE_ID` exist with **"All scopes"** and **"Same value in all deploy contexts"** (including **Production**). Here is the exact verification of the 6 remaining possibilities:

### 9.1 Expected Value of `NETLIFY_SITE_ID` vs. `SITE_ID`
- Per Netlify documentation, `SITE_ID` is a built-in **read-only system variable** holding the site's Project ID UUID, automatically exposed in both builds and Netlify Functions runtime.
- `NETLIFY_SITE_ID` is the CLI/API convention for that **exact same UUID** (under *Project configuration → General → Project information* — **not** the site name or `.netlify.app` URL).
- Because `getNetlifyBlobsCredentials()` checks `process.env.NETLIFY_SITE_ID || process.env.SITE_ID`, **even if `NETLIFY_SITE_ID` were shadowed or unset, Netlify's built-in `SITE_ID` would normally still be populated** — making `NETLIFY_BLOBS_TOKEN` (or a stale deploy snapshot) the primary suspect.

### 9.2 Exact Installed `@netlify/blobs@11.1.7` SDK Behavior
Inspected directly in `node_modules/@netlify/blobs/dist/chunk-SQCJ2S3G.js`:
- `getStore({ name: 'secret-agent-rooms', siteID, token })` creates a `Client` with `this.edgeURL === undefined` (`edgeAccess === false`).
- It completely bypasses `NETLIFY_BLOBS_CONTEXT`, `globalThis.netlifyBlobsContext`, `connectLambda()`, and `uncachedEdgeURL` — so `BlobsConsistencyError` **cannot** be triggered by this path.
- All reads/writes hit `https://api.netlify.com/api/v1/blobs/${siteID}/secret-agent-rooms/${key}` with `Authorization: Bearer ${token}` and signed URL negotiation (`SIGNED_URL_ACCEPT_HEADER`).
- **Crucial conclusion:** SDK initialization **is NOT causing the current error** because `netlify/functions/game.ts` throws `STORAGE_CONFIG_ERROR` on line 197 *before* `getNetlifyStore()` is ever called.

### 9.3 Production Runtime Detection Check
- `isProductionEnvironment()` checks `process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)`.
- On Netlify Functions, `AWS_LAMBDA_FUNCTION_NAME` is legitimately present, so this **correctly** detects the production runtime (no misclassification).

### 9.4 Ranked Remaining Causes (Env Availability vs. Init vs. Stale Deploy)
1. **Stale deploy snapshot (most likely):** Netlify binds environment variables to serverless functions **at deploy time**. If the live Published deploy (`b0481d4`) finished *before* `NETLIFY_BLOBS_TOKEN` or `NETLIFY_SITE_ID` were created, updated, or switched to **All scopes**, the running function still sees the old snapshot until a **new Production deploy** is triggered. *(Confirmed the live code IS `b0481d4` because the exact string `"Agency production cloud storage is unconfigured..."` was introduced in `b0481d4`.)*
2. **Subtle name typo or empty/whitespace value:** e.g., `NETLIFY_BLOB_TOKEN` (missing `S`) vs. `NETLIFY_BLOBS_TOKEN`, or a blank value saved in the UI.
3. **Wrong Netlify site/project dashboard:** Checking variables on a duplicate/older project while production points to another project.
4. **Ruled out:** Blobs SDK initialization failure, missing `uncachedEdgeURL`, bad PAT token, or expired PAT (any of those would pass the guard and return `503 STORAGE_UNAVAILABLE`, not `503 STORAGE_CONFIG_ERROR`).

### 9.5 How to Distinguish the Exact Cause Safely (Zero Secrets, Zero Writes)
1. **Compare timestamps in Netlify UI (zero changes needed):**
   - Check **Deploys** → Published Production deploy timestamp.
   - Check **Project configuration → Environment variables** → last updated date of `NETLIFY_BLOBS_TOKEN` and `NETLIFY_SITE_ID`.
   - If either variable was created/edited *after* the published deploy → **100% confirmed stale deploy**.
2. **Verify exact character-by-character spelling** of `NETLIFY_BLOBS_TOKEN` and `NETLIFY_SITE_ID` (without revealing values).
3. **After an approved Production redeploy (with P0 FIX 13 logging):** Send one harmless read-only request:
   `POST https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game` with JSON body `{"action":"GET_ROOM","roomCode":"ZZZZZZ"}` (creates nothing, modifies nothing), then inspect the outcome:
   - **`404 ROOM_NOT_FOUND`:** Both variables work AND Netlify Blobs origin API is healthy.
   - **`503 STORAGE_CONFIG_ERROR`:** Open **Logs → Functions → game**; the P0 FIX 13 log prints **only the missing variable name(s)** (`Missing in Functions runtime: NETLIFY_BLOBS_TOKEN` or `NETLIFY_SITE_ID` — never values).
   - **`503 STORAGE_UNAVAILABLE`:** Both variables **are** reaching the runtime, and the Blobs API call itself failed (expired PAT, wrong `NETLIFY_SITE_ID` UUID, or Netlify API error).

### 9.6 Is `ALLOWED_ORIGINS` Required for the Upcoming Release?
- **YES — MANDATORY before deploying P0 FIX 01–13.**
- Currently deployed `b0481d4` still emits `Access-Control-Allow-Origin: *`.
- Our local hardened code (`P0 FIX 05–13`) **fails closed in production** (never emits `*`; returns `403 ORIGIN_FORBIDDEN` if `ALLOWED_ORIGINS` is unset or does not match the browser `Origin`).
- **Exact required value to configure in Netlify before deploying:**
  ```text
  ALLOWED_ORIGINS=https://secret-agent-find-the-imposter.netlify.app
  ```
  - **Scope:** `All scopes` (or specifically `Functions`)
  - **Deploy context:** `Production` (include custom domains or Playgama-approved origin(s) later as comma-separated values; trailing slashes and casing are normalized automatically).

### 9.7 Recommended Next Steps (Awaiting Your Approval)
1. Check the **Published deploy timestamp** vs. when `NETLIFY_BLOBS_TOKEN` and `NETLIFY_SITE_ID` were saved/updated.
2. Confirm exact spelling of `NETLIFY_BLOBS_TOKEN` and `NETLIFY_SITE_ID` (without sharing values).
3. Add `ALLOWED_ORIGINS=https://secret-agent-find-the-imposter.netlify.app` (scoped to `Functions`, context `Production`) **before** deploying P0 FIX 01–13.
4. Once you approve, trigger a clean deploy (either redeploy `b0481d4` first to confirm Blobs works, or commit + push + deploy the full verified P0 FIX 01–13 release) and run the single read-only `GET_ROOM` smoke check above.

**Stopped after P0 FIX 13 follow-up investigation. No code edits, commits, pushes, deploys, token edits, or production requests were made.**

---

## 10. Final Read-Only Pre-Deploy Verification

### 10.1 Git Working Tree & Diff Summary
- **Local `HEAD`:** `b0481d4` (`2026-10-31 01:17:35 +0530` — *Configure Netlify Blobs origin API access with strong consistency and ETag CAS*)
- **Tracked files modified (34 files, `+2803 / -670` lines):** All P0 FIX 01–13 edits remain intact (`.gitignore`, `netlify/functions/game.ts`, `package.json`, `package-lock.json`, `tailwind.config.js`, `src/App.tsx`, `src/components/layout/Navbar.tsx`, `src/pages/{Discussion,FinalLeaderboard,HowToPlay,RematchLobby,RoleReveal,RoomConnection,RoundSummary,Voting}.tsx`, `src/server/{discussionManager,finalResultsManager,matchHistoryManager,rematchManager,roomManager,scoreManager,security,storage,storageFixTest,votingManager,phase4Test,phase6Test..phase10Test}.ts`, `src/services/gameApi.ts`, `src/styles/design-system.css`, `src/types/game.ts`).
- **Untracked additions not in `b0481d4`:** `src/pages/DuelGuess.tsx`, `src/server/{duelManager,rateLimiter,p0Fix01Test..p0Fix09Test}.ts`, `src/services/playgamaBridge.ts`, `src/vite-env.d.ts`, `vite.playgama.config.ts`, `playgama/playgama-bridge-config.json`, `scripts/package-playgama.mjs`, `playwright.config.ts`, `e2e/`, `P0_FIX_05..13` reports, `PLAYGAMA_SUPPORT_REQUEST.md`, `PLAYGAMA_BACKEND_READINESS_CHECKLIST.md`.

### 10.2 P0 FIX 13 Diagnostic Logging Confirmation
Verified present locally:
- `src/server/storage.ts`: `getNetlifyBlobsCredentials()` (`.trim()` on `NETLIFY_SITE_ID`/`SITE_ID`, `NETLIFY_BLOBS_TOKEN`/`NETLIFY_AUTH_TOKEN`, `NETLIFY_API_URL`) and `getMissingNetlifyBlobsConfig()` (returns missing variable **names only**, never values).
- `netlify/functions/game.ts`: logs `[CRITICAL] Netlify production environment detected without required Blobs API credentials. Missing in Functions runtime: ${missingVars.join(', ')}. ...`.

### 10.3 Exact Environment Variable Names Expected by Source Code (Names Only)
- **Server / Netlify Function (`src/server/storage.ts`, `netlify/functions/game.ts`):**
  - `NETLIFY_SITE_ID` (fallback: `SITE_ID`) — required in production
  - `NETLIFY_BLOBS_TOKEN` (fallback: `NETLIFY_AUTH_TOKEN`) — required in production
  - `ALLOWED_ORIGINS` — **required in production** once P0 FIX 05–13 is deployed (fails closed with `403 ORIGIN_FORBIDDEN` if unset)
  - `NETLIFY_API_URL` — optional override
  - `NETLIFY`, `AWS_LAMBDA_FUNCTION_NAME` — platform-supplied runtime detection
  - `LOCAL_STORE_FILE` — non-production E2E isolation only (ignored in production)
- **Frontend build-time (`src/`, `vite.playgama.config.ts`):**
  - `VITE_API_ENDPOINT` — optional (defaults to `/.netlify/functions/game`)
  - `VITE_ROUTER_MODE` — optional (`hash` used only by Playgama ZIP build)

### 10.4 Live Read-Only Production Endpoint Verification
One non-mutating request sent:
`POST https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game`
Body: `{"action":"GET_ROOM","roomCode":"ZZZZZZ"}`

Observed live response (`2026-12-26 10:35:54 GMT`, request ID `01MARYQPFM6H1AFK6QKF9WV18H`):
- **Status:** `HTTP/2 503`
- **Headers:** `access-control-allow-origin: *` (**no** `Vary: Origin`, **no** `X-RateLimit-Scope: instance`)
- **Body:** `{"success":false,"error":"Agency production cloud storage is unconfigured. Netlify Site ID (NETLIFY_SITE_ID) and Personal Access Token (NETLIFY_BLOBS_TOKEN) must be configured in Netlify environment variables.","code":"STORAGE_CONFIG_ERROR"}`

**What this proves conclusively:**
1. Production is **still running pre-P0-FIX-05 commit `b0481d4`** (evidenced by `access-control-allow-origin: *` and absence of `Vary: Origin` and `X-RateLimit-Scope: instance`).
2. Production is failing **before** `getNetlifyStore()` is called (`STORAGE_CONFIG_ERROR`).

### 10.5 Comparison Table

| Item | Value | Source / Verification Status |
|---|---|---|
| **Current production commit** | `b0481d4` (inferred from `access-control-allow-origin: *` + `STORAGE_CONFIG_ERROR` string) | Verified indirectly via live HTTP fingerprint; exact commit SHA on **Deploys** requires manual confirmation |
| **Current production deploy timestamp** | *Requires manual verification* | Netlify dashboard not accessible from this session |
| **Local `HEAD` commit** | `b0481d4` (`2026-10-31 01:17:35 +0530`) | Verified via `git log -n 1` (all P0 FIX 01–13 changes are uncommitted on top of `b0481d4`) |
| **`NETLIFY_BLOBS_TOKEN` last-updated timestamp** | *Requires manual verification* | Netlify dashboard not accessible from this session |
| **`NETLIFY_SITE_ID` last-updated timestamp** | *Requires manual verification* | Netlify dashboard not accessible from this session |

### 10.6 Exact `ALLOWED_ORIGINS` Value Required for Production
```text
ALLOWED_ORIGINS=https://secret-agent-find-the-imposter.netlify.app
```
- **Scope:** `All scopes` (or specifically `Functions`)
- **Deploy context:** `Production`
- *(Must be configured **before** deploying P0 FIX 01–13; otherwise browser API calls return `403 ORIGIN_FORBIDDEN`.)*

### 10.7 Safest Deployment Sequence & Rollback Plan
1. **Before pushing anything (in Netlify UI):**
   - Compare the **Published deploy timestamp** vs. the **last-updated timestamps** of `NETLIFY_BLOBS_TOKEN` and `NETLIFY_SITE_ID`.
   - Double-check exact spelling of `NETLIFY_BLOBS_TOKEN` and verify the value is non-empty (do not print it).
   - Add `ALLOWED_ORIGINS=https://secret-agent-find-the-imposter.netlify.app` (`All scopes` / `Functions`, `Production`).
2. **Optional zero-code-change isolation test (fastest root-cause proof):**
   - Click **Deploys → Trigger deploy → Deploy site** on the *existing* `b0481d4` deploy first, then re-send the read-only `GET_ROOM` request.
   - If it flips from `503 STORAGE_CONFIG_ERROR` to `404 ROOM_NOT_FOUND`, the issue was **100% confirmed stale deploy snapshot**.
3. **Full P0 FIX 01–13 release (only after your explicit approval):**
   - Commit the verified working tree cleanly to a release branch (or `main`) without committing `.netlify/`, `dist-playgama/`, or `releases/`.
   - Push to GitHub and deploy via Netlify.
   - Immediately run the single read-only `POST {"action":"GET_ROOM","roomCode":"ZZZZZZ"}` check + inspect headers (`Vary: Origin`, `X-RateLimit-Scope: instance`, exact `Access-Control-Allow-Origin` for allowed origin, `403` for disallowed origin).
   - If `503 STORAGE_CONFIG_ERROR` persists, read **Logs → Functions → game** for the exact missing variable name(s) printed by P0 FIX 13.
   - Test one Classic 3P room and one Duel 2P room live in real browsers.
4. **Rollback plan:**
   - Instant rollback via **Netlify Deploys → previous published deploy (`b0481d4`) → Publish deploy** (zero DB migration risk; room JSON schema stays backward-compatible for `WAITING`/fresh rooms).
   - Note: `HEAD` remains `b0481d4` on GitHub so Git history stays completely clean.

**Stopped after P0 FIX 13 final pre-deploy verification. Zero code edits, commits, pushes, deploys, env modifications, or secret exposures occurred.**
