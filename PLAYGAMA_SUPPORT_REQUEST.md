# Playgama Developer Support Request — External Authoritative Multiplayer Backend Approval

> **Draft only — review and send manually to Playgama Developer Support / your onboarding manager.**
> **Contains zero secrets, API keys, or private credentials.**

---

**Subject:** Technical Approval Request: Dedicated HTTPS Authoritative Backend for *Secret Agent – Find the Imposter* (Social Deduction Multiplayer)

Hello Playgama Team,

We are preparing our HTML5 multiplayer social deduction game, **Secret Agent – Find the Imposter** (built with React, TypeScript, Vite, and `@playgama/bridge@2.5.3`), for Playgama Sandbox testing and Qualification.

Before uploading our build archive, we would like written confirmation on whether our game can use its existing **dedicated, server-authoritative HTTPS backend** to preserve game fairness and secret-information privacy.

### About the Game & Why a Client-Host Relay Is Not Safe Here
- **Genre:** Online social deduction (2-player Duel Mode and 3–8-player Classic Mode, 3 rounds per match).
- **Zero accounts / zero login:** Players join private rooms instantly using a 6-character code — no email, password, or external registration.
- **Strict secret-information requirements:**
  - All Agents receive the same secret word; **exactly one Imposter must never see the secret word**.
  - Individual votes must remain hidden from all players until voting concludes.
  - Timers, Duel Word Guess matching, vote tallies, and scoring must be authoritative.
- **Why `bridge.multiplayer` (host-authoritative relay) cannot protect this game:**
  - Because `bridge.multiplayer` executes game logic on one player's browser (`host`) with no custom server-side code, the **Host's browser must hold the secret word, role assignments, and ballots**.
  - If the Host is assigned the Imposter (or inspects DevTools / `syncState`), they can read the secret word and cheat trivially — breaking both Duel Mode (2P) and Classic Mode (3–8P).

### Technical Summary of Our Proposed Backend
- **Archive itself:** Fully self-contained HTML5 ZIP (~226 KB compressed, ~864 KB unpacked), `index.html` at root, relative `./` asset paths, `HashRouter`, and `playgama-bridge.js` bundled locally inside the archive (`mode: 'local'`). **Zero external CDN assets, zero external fonts, zero external analytics, and zero outbound links.**
- **Only external call during gameplay:** `POST` JSON requests (`Content-Type: application/json`, max 16 KiB payload) to a single HTTPS endpoint:
  - `https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game`
- **Internal persistence:** The backend function stores ephemeral room/match state internally in **Netlify Blobs** (clients never connect to Netlify Blobs directly and never receive database credentials).
- **Security & privacy:**
  - Random per-room session tokens verified with constant-time comparison (`timingSafeEqual`).
  - Strict CORS origin allowlist (`ALLOWED_ORIGINS`, never wildcard `*`, `Vary: Origin`, `403` for unlisted origins).
  - Request body-size cap (`16 KiB`), input sanitization, and rate limiting.
  - Zero personal data collected; session tokens are never sent to Playgama Bridge.
  - No live ads enabled until approved and configured through Playgama.
- **Local persistence note:** The client currently stores only an ephemeral room session token (`secret_agent_session`) for browser refresh recovery, with an in-memory fallback when `localStorage` is restricted. We can migrate this token handling to `bridge.storage` if required.

### Questions for Written Confirmation
1. **Are external HTTPS API requests allowed for HTML5 games during Playgama Qualification?**
2. **Can our game use our dedicated Netlify Functions endpoint (`https://secret-agent-find-the-imposter.netlify.app/.netlify/functions/game`)?**
3. **Can that backend use Netlify Blobs internally** (server-to-server only; never exposed to the client)?
4. **Are there CSP (`connect-src`), CORS, iframe sandbox, or domain restrictions we should account for?** If approved, which exact hosting/iframe `Origin` domain(s) should we add to our `ALLOWED_ORIGINS` allowlist?
5. **Is a formal exception available for dedicated server-authoritative multiplayer backends** (specifically for social deduction / hidden-information games)?
6. **Can the game use the same approved backend for both Qualification and public release** across Playgama partner portals (or only on specific portals)?
7. **Are there any additional approval, privacy, SLA, or `bridge.storage` requirements** (including for our ephemeral room session token) before we submit to Playgama Sandbox?

Thank you for your guidance! Once we receive your confirmation on the questions above, we will configure the exact approved origin list, finalize our Sandbox build, and share it for review.

Best regards,
*Yash Sevra --> Independent Game Developer*
*Repository:* `https://github.com/YRSevra/secret-agent-find-the-imposter`
*Standalone Reference:* `https://secret-agent-find-the-imposter.netlify.app/`
