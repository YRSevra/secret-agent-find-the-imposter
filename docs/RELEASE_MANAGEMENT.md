# Central Release & Update Management Guide

Secret Agent uses a **single release manifest** (`public/version.json` mirrored in `src/config/release.ts`) so shipping a future update never requires editing scattered files.

## One-Command Version Bump
```bash
node scripts/bump-release.mjs 0.5.1 "Faster mobile voting and improved clues"
```
This automatically updates:
1. `package.json` (`version`)
2. `public/version.json` (`currentVersion`, `latestVersion`, `releaseDate`, `updateMessage`, `releaseNotes`)
3. `src/config/release.ts` (`APP_VERSION`, `releaseDate`)
4. `public/sw.js` (`CACHE_VERSION`)

## Optional vs. Mandatory Releases
Edit `public/version.json`:
- `mandatoryUpdate: true` — forces players on older versions to tap **UPDATE NOW** before continuing (use only for critical security/protocol changes).
- `minimumSupportedVersion` — any installed client below this semver automatically receives a mandatory update prompt.
- `androidApk` — flip `available: true` and provide `url` (HTTPS only!), `version`, `sizeLabel`, `sha256` **only** after hosting a real signed release APK.

## How Updates Work for Players
- **Installed PWA (Android Chrome / Desktop):**
  - App checks `./version.json?t=<timestamp>` with `cache: 'no-store'` on launch, every 10 minutes, and when coming back online.
  - Shows a clean **Update Ready** dialog with **What's New** and **UPDATE NOW**.
  - Optional updates are **deferred during active matches** (`/room/:code/*`) so games are never disrupted.
  - Tapping **UPDATE NOW** activates the waiting Service Worker, clears stale caches (preserving audio, theme, and session preferences), and reloads into the new release.
- **Native Signed Android APK (future Play Store or direct download):**
  - Separate mechanism from PWA! See `docs/ANDROID_APP_AND_UPDATES.md` for Google Play In-App Updates and secure direct-APK update verification (never claims silent auto-install without Android OS confirmation).

## Release Checklist
1. `node scripts/bump-release.mjs <x.y.z> "<summary>"`
2. `npm test && npm run lint && npm run build && npm run test:e2e`
3. Commit & push to `main` → Netlify deploys automatically.
4. Verify live `GET /version.json` returns the new version and existing installed PWAs see the update banner.
