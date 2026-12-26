# P0 FIX 06 — Gameplay Reliability & UI State Recovery Report

> **Scope:** Local gameplay reliability, polling resilience, loading/error exits, and phase-transition hardening. All **P0 FIX 01–05** changes are preserved. No commits, pushes, deployments, paid services, or Netlify environment variable changes were made.

## 1. Modified & Created Files

- **New:**
  - `src/server/p0Fix06Test.ts` — Regression suite (server handler + static frontend contract checks)
  - `P0_FIX_06_GAMEPLAY_REPORT.md` — This report
- **Modified:**
  - `src/pages/Discussion.tsx` — Authoritative `getDiscussion` polling, expiry trigger, `visibilitychange` re-sync, `applyDiscussionState` monotonicity guard, unmount/in-flight guards, container-scoped chat scroll, retry button
  - `src/pages/RoundSummary.tsx` — Safe `setIsLoading(false)` exits across all error/terminal paths, `isPollingRef`/`isMountedRef`/`isApplyingScoringRef`, phase redirects, retry button
  - `src/pages/RematchLobby.tsx` — Safe `setIsLoading(false)` exits across all error/terminal paths, `isPollingRef`/`isMountedRef`, single-shot expiry check via `triggeredExpiryRematchIdRef`, `CLOSED`/`EXPIRED`/`MATCH_COMPLETED` handling, retry button, error handling on cancel
  - `src/pages/FinalLeaderboard.tsx` — Added `isPollingRef`/`isMountedRef`, `loadedFinalMatchIdRef` (stops redundant `getFinalResults` polling once loaded), `CLOSED`/`EXPIRED` handling
  - `src/server/rematchManager.ts` — 3-attempt CAS retry loop on `getRematchStatus` expiry transition; `respondRematch` rejects `CANCELLED`/`EXPIRED` rematches (`REMATCH_NOT_ACTIVE`)
  - `package.json` — Added `test:p0fix06` to `scripts.test`

## 2. Discussion Polling Fix (`src/pages/Discussion.tsx`)

- Switched from `getRoom`-only updates to authoritative `GameApiService.getDiscussion(code)` polling whenever `latestRoom.currentDiscussion` exists.
- Triggers a single prompt expiry check (`triggeredExpiryDiscIdRef`) when the server-synced countdown reaches `00:00` while `status === 'ACTIVE'`.
- Listens to `visibilitychange` to immediately re-sync when a backgrounded browser tab becomes visible.
- Uses `applyDiscussionState` (`discussionId`, `version`, `status` monotonicity) so delayed responses cannot overwrite newer state.
- Fixed chat auto-scroll to scroll only the chat container (`chatContainerRef`) when `messages.length` increases instead of calling `scrollIntoView()` on the entire page.
- Added `isMountedRef` and `isSubmitting` guards across `handleStartDiscussion`, `handleSubmitQuestion`, `handleSubmitAnswer`, `handleSendMessage`, and `handleStartVoting`.
- Added recoverable `RETRY CONNECTION` button on the error card and tracked `isNetworkErrorRef` so transient errors clear upon recovery without hiding validation errors.

## 3. RoundSummary Loading & Error Improvements (`src/pages/RoundSummary.tsx`)

- Every failure/terminal path (`ROOM_NOT_FOUND`, `STORAGE_CONFIG_ERROR`, `UNAUTHORIZED`, `MATCH_NOT_FOUND`, `CLOSED`, `EXPIRED`, `>= 3` consecutive transient errors, `catch`) now exits `isLoading` cleanly.
- Added `isPollingRef`, `isMountedRef`, and `isApplyingScoringRef` to prevent overlapping polls, unmount state updates, and parallel duplicate `applyRoundScoring` calls.
- Preserved Round 3 `MATCH_COMPLETED` summary display (does **not** auto-redirect away until user clicks **View Final Leaderboard**) while routing cleanly on `ROLE_REVEAL`, `DISCUSSION`, `DUEL_GUESS`, `VOTING`, `REMATCH_PENDING`, and `REMATCH_READY`.
- Added accessible **RETRY LOADING SCORES** action alongside **RETURN TO BASE**.

## 4. RematchLobby Loading & Error Improvements (`src/pages/RematchLobby.tsx` + `src/server/rematchManager.ts`)

- Fixed all loading paths so `isLoading` always clears on `ROOM_NOT_FOUND`, `STORAGE_CONFIG_ERROR`, `CLOSED`, `EXPIRED`, `>= 3` transient errors, and `catch`.
- Added `isPollingRef`, `isMountedRef`, and `triggeredExpiryRematchIdRef` (single-shot `getRematchStatus` expiry verification with error feedback).
- Added error handling on `handleCancelRematch` (no longer navigates blindly if cancellation fails).
- Added **RETRY CONNECTION** button on the error card.
- Server-side `RematchManager.getRematchStatus` now retries on concurrent CAS conflict when persisting expiry; `respondRematch` rejects `CANCELLED` and `EXPIRED` rematches (`REMATCH_NOT_ACTIVE`) so cancelled invites cannot be reopened.
- Polling interval normalized to `2000ms` (matching other gameplay screens).

## 5. Phase-Transition Audit Summary

| Transition | Verified Status |
| :--- | :--- |
| `WAITING` → `ROLE_REVEAL` | `RoomConnection.tsx` redirects; `RoleReveal.tsx` fetches `getMyRole` once/round |
| `ROLE_REVEAL` → `DISCUSSION` | `RoleReveal.tsx` redirects; `Discussion.tsx` polls `getDiscussion` |
| `DISCUSSION` → `VOTING` (Classic) | `Discussion.tsx` redirects; `Voting.tsx` polls `getVoting` (P0 FIX 01) |
| `VOTING` → `TIE_DISCUSSION` → `REVOTE` | Server-authoritative via `VotingManager.getVoting` with CAS retry (P0 FIX 01) |
| `VOTING` → `ROUND_SUMMARY` | `Voting.tsx` routes after `COMPLETED`; `scoreManager` blocks incomplete states (P0 FIX 01) |
| `DISCUSSION` → `DUEL_GUESS` → `ROUND_SUMMARY` (Duel) | `Discussion.tsx` triggers `startDuelGuess`; `DuelGuess.tsx` polls `getDuelGuess` (P0 FIX 02) |
| `ROUND_SUMMARY` → next round (`ROLE_REVEAL`) | Host triggers `startNextRound`; `RoundSummary.tsx` redirects all players |
| Final round (`MATCH_COMPLETED`) → `FinalLeaderboard` | `RoundSummary.tsx` displays Round 3 summary with button to `/final-results`; `FinalLeaderboard` caches `finalResults` per `matchId` |
| `MATCH_COMPLETED` → `REMATCH_PENDING` / `REMATCH_READY` → `ROLE_REVEAL` | `FinalLeaderboard` / `RematchLobby` synchronize; duplicate `REQUEST_REMATCH` is idempotent |
| `CLOSED` / `EXPIRED` | Handled cleanly across `RoomConnection`, `RoleReveal`, `Discussion`, `Voting`, `DuelGuess`, `RoundSummary`, `FinalLeaderboard`, and `RematchLobby` |

## 6. Polling & Network Resilience Changes

- All gameplay pages now use `2000ms` intervals with `isPollingRef` in-flight guards and `isMountedRef` unmount guards (StrictMode-safe).
- Eliminated redundant per-poll `getFinalResults` requests in `FinalLeaderboard.tsx` (`loadedFinalMatchIdRef`).
- Eliminated redundant per-poll `getMyRole` requests in `RoleReveal.tsx`, `Discussion.tsx`, and `Voting.tsx` (`loadedRoleRoundRef`, P0 FIX 03).
- Added `visibilitychange` fast re-sync on `Discussion.tsx`.

## 7. New Test Results (`test:p0fix06` — 25/25 PASS)

- Static contract checks verifying `Discussion.tsx`, `RoundSummary.tsx`, and `RematchLobby.tsx` polling/loading/retry/stale-response guards.
- Server tests verifying:
  - Discussion expiry via `GET_DISCUSSION` under concurrent polls + injected transient `saveRoom` failure (single `discussionId`, transitions to `EXPIRED`).
  - Refresh recovery into Classic `VOTING` after expired discussion.
  - Idempotent repeated `REQUEST_REMATCH` (same `rematchId`, no duplicate rematch).
  - Cancelled rematch rejects late `RESPOND_REMATCH` (`REMATCH_NOT_ACTIVE`).
  - Concurrent `GET_REMATCH_STATUS` expiry cleanly transitions room back to `MATCH_COMPLETED`.
  - Duel Mode discussion expiry → `START_DUEL_GUESS` → guess → scoring.

## 8. Full Regression Test Results (`npm test`)

All **16 suites passed (697 assertions):**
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
- `test:p0fix06`: 25/25

## 9. Lint, Build & Diff Check

- `npm run lint`: **PASS** (0 errors, 0 warnings)
- `npm run build`: **PASS** (`tsc -b && vite build`, 2.96s — `dist/assets/index-DDgrU6Py.js` `412.70 kB` / `101.86 kB` gzip)
- `git diff --check`: **PASS** (clean)

## 10. Remaining Limitations (Honest Scope)

1. **No DOM/browser test runner installed:** `p0Fix06Test.ts` verifies server-side transitions/CAS/recovery and static frontend wiring contracts — it does **not** prove React rendering, timer UI ticks, or multi-browser behavior. A Playwright multi-context E2E suite is recommended before launch.
2. **Distributed rate limiting:** `InstanceRateLimiter` remains per-instance (`isDistributed: false`), as documented in P0 FIX 05.
3. **Remaining P2/UI & Playgama items from Phase 1 audit:** undefined Tailwind utilities (`agency-danger`, `animate-in`, `animate-spin-slow`, `animate-fade-in`, `scrollbar-none`), HTML entity double-escaping in `DiscussionManager.sanitizeText`, `HowToPlay.tsx` rule/scoring copy drift, mid-round player disconnect handling in `RoomManager.leaveRoom`, and Playgama Bridge / `HashRouter` / `VITE_API_ENDPOINT` packaging.
4. **Live Netlify production infrastructure** has not been directly tested.
