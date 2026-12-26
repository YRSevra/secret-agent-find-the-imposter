# P0 FIX 11 — Secure Multiplayer Architecture Investigation Report

**Project:** Secret Agent – Find the Imposter
**Repository:** `/Users/YASH/Portfolio/GITHUB/Gaming_Project/MULTIPLAYER_GAME`
**Date:** 2026-12-26
**Git HEAD:** `b0481d4` (branch `main`, zero commits/pushes/deploys/uploads made)
**Source Modifications Made in This Phase:** **None** (investigation & architecture report only)

---

## FINAL VERDICT: **B — Hybrid architecture recommended**

> **Important distinction:** Playgama's **`bridge.multiplayer` SaaS relay alone cannot safely enforce** Secret Agent's secret-word privacy, vote secrecy, and anti-cheat scoring invariants because it is a **host-authoritative client relay with no custom server-side execution**. Therefore, migrating our authoritative logic onto `bridge.multiplayer` would break core game security.
>
> The recommended path is a **Hybrid Architecture**:
> 1. **Standalone website (`secret-agent-find-the-imposter.netlify.app`):** Keep the hardened **server-authoritative backend** (Netlify Functions + Netlify Blobs today; optional future move to Cloudflare Durable Objects / Colyseus for WebSockets and lower write latency).
> 2. **Playgama Qualification & Public Release:** Request **written exception/approval** from Playgama for our dedicated server-authoritative HTTPS backend (`VITE_API_ENDPOINT` + Netlify `ALLOWED_ORIGINS`) specifically because social deduction games require trusted server secrecy. **Never** move secret-word assignment, ballot tallying, Duel Guess comparison, or scoring onto an untrusted player's browser.
> 3. **Optional zero-network fallback (if Playgama strictly denies external APIs on certain portals):** Add a **Local Pass-and-Play** mode (same device, zero external requests) rather than shipping an insecure, cheat-trivial online relay.

---

## 1. Evidence from Official Playgama Documentation & Shipped SDK Types

### Directly verified from `node_modules/@playgama/bridge@2.5.3/dist/types/modules/multiplayer/`
- **`constants.d.ts`:**
  - `MULTIPLAYER_DEFAULTS.TYPE = "relay"`
  - `MULTIPLAYER_DEFAULTS.API_BASE = "https://playgama.com/api/bridge/v1/relay"`
  - `MULTIPLAYER_DEFAULTS.MAX_PLAYERS = 4` (official docs confirm configurable `2`–`16`)
  - `HOST_SYNC.UPDATES_PER_SECOND = 1`
  - `MULTIPLAYER_TARGET = { ALL: "all", OTHERS: "others", HOST: "host" }`
- **`types.d.ts` & `transport/types.d.ts`:**
  - `MultiplayerSendOptions.to?: MultiplayerTarget | string | string[]` — **supports targeted messaging** (`'others'`, specific `playerId`, or `playerId[]`).
  - `syncState<T>({ getState, applyState, updatesPerSecond })` — replicates host state object across connected clients (for seamless host migration).
  - `setRoom({ isOpen, isVisible, properties })` and `setPlayer(properties)` — flat public metadata (`Record<string, string | number | boolean | ...>`).
  - `MultiplayerRoom` exposes `hostPlayerId`, `inviteCode`, `players`, `properties`, `isHost`, `isReady`, `connectionState`.
  - **No server-side scripts, cloud functions, private vault, or server-authoritative validation hooks exist** in the relay API.

### Directly verified from `wiki.playgama.com`
- **Host-authoritative model:** *"One player in the room is automatically designated as the host. The game instance running on the host's device acts as the authority (deciding game logic), while other players transmit their actions to the host and mirror its responses."*
- **Host migration:** If the host leaves or drops connection, the server promotes another participant and optionally copies `syncState` to maintain the room.
- **Room limits & visibility:** Default `maxPlayers: 4` (configurable `2`–`16`), 8-character alphanumeric invite code, hidden by default (`isVisible: false`).
- **Configuration:** Requires `saas.publicToken` from *Bridge SaaS → Multiplayer* in `playgama-bridge-config.json` (otherwise `isSupported === false`).
- **External requests policy:**
  - General Technical Requirements (Section 1.2.5) forbid external resources/assets and external analytics systems.
  - Platform-specific rules vary (for example, Xiaomi partner documentation explicitly permits external backend requests outside sanctioned countries), whereas standard Playgama Qualification expects multiplayer games to use `bridge.multiplayer` unless an external backend is approved.

---

## 2. Three-Approach Architecture Comparison

| Criterion | **A. Existing Netlify Functions + Blobs** | **B. Playgama `bridge.multiplayer` (SaaS Relay)** | **C. Dedicated Authoritative Server (e.g. Cloudflare Durable Objects / Colyseus)** |
|---|---|---|---|
| **Playgama Qualification / Sandbox** | **Risk / Blocker** unless Playgama approves external API host | **Native fit** (designed for Playgama SaaS) | **Same external-host risk as A** (requires Playgama approval) |
| **External network requests** | Yes (`POST /.netlify/functions/game` → cross-origin HTTPS) | Uses Playgama's own `/api/bridge/v1/relay` | Yes (HTTPS / WebSocket to dedicated domain) |
| **Room creation & joining** | 6-char CSPRNG code + atomic `onlyIfNew` CAS | 8-char invite code + optional public room list / quick-match | 6-char code + instant in-memory room lookup |
| **Hidden role & secret-word privacy** | **STRONG** (server-only; Imposter never receives word) | **BROKEN vs. malicious Host** (Host browser holds `secretWord` & `playerRoles`) | **STRONG** (server-only; identical guarantee to A) |
| **Host cheating / tampering** | **Prevented** (Host only triggers allowed transitions via server checks) | **UNMITIGABLE** (Host decides logic, votes, word checks, winners, scores) | **Prevented** (server owns entire state machine) |
| **Vote privacy & tally integrity** | **STRONG** (`privateVotes` stripped from public responses until completed) | **BROKEN vs. malicious Host** (Host collects and tallies every vote in browser memory) | **STRONG** (server-only private ballot store) |
| **Authoritative timers** | **STRONG** (server UTC `endTime` checked on every request) | **WEAK** (Host clock can stall, skip, or fake expiry) | **STRONG** (server timers + WebSocket push) |
| **Reconnect & refresh recovery** | **STRONG** (`localStorage` + `GET_MY_ROLE` verified against server token) | **Moderate** (needs `syncState` — which leaks secret state if stored there!) | **STRONG** (token auth + instant state push) |
| **Rematch & active-game departure** | **STRONG** (CAS-protected, verified in P0 FIX 08 / 08.1) | **Complex** (requires full host-migration state rebuild without leaking secrets) | **STRONG** (single-threaded per-room state, native disconnect event) |
| **2–8 player support** | **YES** (2 Duel / 3–8 Classic) | **YES** (configurable `2`–`16`, default `4`) | **YES** (2–8+ easily) |
| **Cost & maintainability** | Low (free/low Netlify tier), **6 HTTP round trips/write** in Blobs API, polling overhead | Low/managed by Playgama SaaS (beta; pricing per dashboard terms) | Low ($0–$5/mo starter on Cloudflare Durable Objects / Fly.io); eliminates polling |

---

## 3. Deep Security Analysis of `bridge.multiplayer`

### What `bridge.multiplayer` *Can* Do
- Prevent **non-host Player B** from intercepting **non-host Player C's** direct message in transit via `send(type, data, { to: targetPlayerId })` (assuming the relay enforces recipient filtering on the server side).
- Broadcast room lobby updates (`room.properties`, `player.properties`) and public game snapshots (`syncState`).
- Support 2–16 players and automatic host failover.

### Why It *Cannot* Guarantee Secret Agent's Security Invariants
1. **Host-is-Imposter Total Compromise:** Someone must pick the secret word and role assignments. In a relay with no server code, the **Host's browser** runs that code. If the Host is assigned Imposter, they can read `secretWord` directly in DevTools or outgoing `send(type, { secretWord }, { to: agentId })` frames.
2. **Host-is-Agent Total Compromise:** Even when an Agent is Host, their browser learns `imposterPlayerId`, every player's private role, and every submitted vote before voting concludes.
3. **Why "Never Assign Host as Imposter" Fails:**
   - In **2-player Duel Mode**, excluding the Host forces the Guest to be Imposter 100% of the time (game is unplayable).
   - In **3–8 player Classic Mode**, the Host *still* knows who the Imposter is and can win trivially (and tell friends).
4. **`syncState` / Host Migration Leak:** Anything stored in `syncState` (so a replacement host can resume an active round) is broadcast to **all** clients at up to 1 Hz. Storing `secretWord`, `playerRoles`, or `privateVotes` there destroys privacy for everyone; omitting them breaks mid-round host migration completely.
5. **Client-Side Tampering:** A modified Host client can manipulate Duel Guess matching, forge vote tallies, award arbitrary scores, freeze or fast-forward timers, or silently drop opponents' messages.
6. **Why Cryptographic Protocols (MPC / Commit-Reveal) Aren't Practical Here:** Commit-reveal can hide ballots until tally, but cannot securely validate a free-text secret word guess or assign hidden roles in a **2-player Duel Mode** against a malicious peer without a trusted third party.

---

## 4. Proof-of-Concept Decision

Per task rules (*"Create a small isolated proof of concept only if it can be tested without modifying the production game architecture"*):
- **No relay PoC was created or deployed**, because (a) no Playgama `saas.publicToken` exists in this repo, and (b) the security impossibility is proved directly from the shipped `@playgama/bridge@2.5.3` TypeScript contracts (`API_BASE: .../v1/relay`, host-only execution, public `syncState`).
- Creating a mocked relay PoC would not prove Playgama relay enforcement or resolve the host-cheat flaw.

---

## 5. Recommended Architecture by Deployment Target

| Target | Recommended Backend | Security Guarantee | Notes |
|---|---|---|---|
| **1. Standalone Netlify Website** (`secret-agent-find-the-imposter.netlify.app`) | Keep **Netlify Functions + Netlify Blobs** (optional later upgrade to Durable Objects/Colyseus WebSockets) | **Full** (server-authoritative, P0 FIX 01–09 preserved) | Already hardened and passing 18/18 unit + 18/18 E2E |
| **2. Playgama Qualification & Public Release** | **Primary:** Request Playgama approval for dedicated HTTPS authoritative backend (`VITE_API_ENDPOINT` + `ALLOWED_ORIGINS`) | **Full** (identical rules, privacy, and anti-cheat) | Must also verify `bridge.storage` policy for ephemeral session token |
| **3. Contingency (if Playgama strictly blocks external backend)** | Add a separate **Local Pass-and-Play Mode** (single device, zero network) *or* clearly label Playgama relay mode as casual/trusted-friends-only with explicit product sign-off | **Full** for Pass-and-Play; **Reduced (host-trusted)** if ever using relay | Never silently downgrade online security without user approval |

### Why Hybrid Beats a Destructive Rewrite
- Preserves 100% of P0 FIX 01–10 security, scoring, vote privacy, Duel Mode, and 2–8 player Classic Mode.
- Requires zero destructive backend deletion.
- Lets Playgama confirm exact multiplayer external-API policy **before** investing 1–2 weeks in any transport migration.
- Keeps the standalone web game ready to launch independently on Netlify.

---

## 6. Estimated Scope (Depending on Playgama's Answer)

| Path | Engineering Scope | Risk |
|---|---|---|
| **Path 1: Approved Netlify Backend (recommended first step)** | **0.5–1 day** (set `VITE_API_ENDPOINT`, rebuild ZIP, set Netlify `ALLOWED_ORIGINS`, optional `bridge.storage` adapter for session key, Playgama Sandbox test) | Low — rejected only if portal CSP strictly blocks external domains |
| **Path 2: Upgrade Backend to Cloudflare Durable Objects / Colyseus** | **3–5 days** (port existing `RoomManager` managers directly onto WebSocket server with zero rule changes) | Low-Medium — eliminates polling & 6-roundtrip Blobs writes; still requires Playgama external-host approval |
| **Path 3: Local Pass-and-Play Mode (zero-network contingency)** | **2–4 days** (reuse existing React screens with screen-handoff cover modal) | Low — 100% compliant with zero-external-requests policy, single device only |
| **Path 4: `bridge.multiplayer` Relay Adapter (only if mandated & security compromise accepted)** | **1–2 weeks** (transport adapter, host-migration state machine, full E2E rewrite, **cannot eliminate Host cheating**) | **High** — fundamentally weakens secret-word & vote privacy |

---

## 7. Verification Status

- **Zero source files modified** in P0 FIX 11; all P0 FIX 01–10 work preserved.
- Quick check executed in this phase:
  - `git status -s` & `git diff --check`: **clean** (zero whitespace/conflict issues, `HEAD` remains `b0481d4`).
  - `npm run test:p0fix09`: **28/28 PASS** (mocked Playgama Bridge v2 suite).
- Most recent full verification (P0 FIX 10, unchanged source):
  - `npm test`: **18/18 suites, 763/763 assertions PASS**
  - `npm run test:e2e`: **18/18 Playwright scenarios PASS**
  - `npm run lint` & `npm run build` & `npm run package:playgama`: **PASS** (`releases/secret-agent-playgama.zip`, 225.58 KB)
- **Not performed:** Actual Playgama Qualification / Sandbox upload, live relay test (no `saas.publicToken`), or physical mobile testing.

---

## 8. Remaining Blockers

1. **Written Playgama clarification needed:** Does Playgama Qualification permit our dedicated server-authoritative HTTPS backend (`secret-agent-find-the-imposter.netlify.app/.netlify/functions/game`) for an anti-cheat social deduction game, and across which partner portals?
2. **Storage moderation clarification:** Does Playgama permit ephemeral session tokens in `localStorage` (with in-memory fallback), or must even temporary room tokens use `bridge.storage`?
3. **Production env readiness (standalone Netlify):** Verify `NETLIFY_SITE_ID`, `NETLIFY_BLOBS_TOKEN`, and `ALLOWED_ORIGINS` before live traffic.

**Stopped after P0 FIX 11. No commits, pushes, deploys, migrations, live ads, or Playgama uploads were made.**
