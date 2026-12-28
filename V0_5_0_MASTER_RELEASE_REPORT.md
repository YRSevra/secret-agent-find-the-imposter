# SECRET AGENT `v0.5.0` — MASTER RELEASE REPORT

**Date:** December 27, 2026  
**Production URL:** https://secret-agent-find-the-imposter.netlify.app/  
**GitHub Repository:** https://github.com/YRSevra/secret-agent-find-the-imposter (`main`)  
**Published Commit:** `8f3e8d0` (`8f3e8d002563448253f59e1354e681b2f0399707`)  
**Netlify Deploy ID:** `6b312d0f27ce0f6f82c3d607` (`Published` Dec 27, 2026 at 8:52 PM GMT+5:30, 16s build)  
**Rollback Deploy References:**
- `v0.4.0` (`5f54cc4`): `6b30f219e8f5f2f52466f538`
- `v0.3.0` (`1f58b5c`): `6b30d2d6386fa6dbb971f068`

---

## Deliverables Summary

1. **Premium Warm-Ivory Light Redesign (+ Optional Dark Mode):**
   - Replaced dark/neon aesthetic with a distinctive **Warm Ivory Dossier** light palette (`#FBF8F3` ivory paper, `#FFFFFF` porcelain cards, `#0E6F56` diplomatic spy emerald, `#C0362C` wax-seal crimson, `#B47412` brass gold, `#171C24` rich ink) via CSS RGB variables in `src/styles/design-system.css` & `tailwind.config.js`.
   - Added optional Midnight Spy dark mode toggle (`src/services/theme.ts`, `src/components/ui/ThemeToggle.tsx`) persisted in `localStorage`.
   - Redesigned `public/logo.svg` (emerald spy fedora + glasses emblem) and regenerated crisp Android icons (`public/icons/icon-192.png`, `icon-512.png`, `icon-512-maskable.png`).
   - Redesigned `Hero.tsx` with editorial serif typography, angled Agent/Imposter dossier illustration, `DEPLOY / PLAY NOW`, `WATCH HINDI TUTORIAL`, `NEW PLAYER? TRY 60s PRACTICE ROUND`, and `HOW TO PLAY`.
   - Added dismissible First-Time Welcome banner on `Home.tsx`.

2. **Central Release Management & Smart Automatic PWA Update System:**
   - Single-source-of-truth config: `public/version.json`, `src/config/release.ts`, one-command bumper `scripts/bump-release.mjs`, and `docs/RELEASE_MANAGEMENT.md`.
   - Production Service Worker (`public/sw.js`) caches static app shell safely, **never** caches `/.netlify/functions/*`, `version.json`, or `/videos/`, cleans old caches on activation, and honors controlled `SKIP_WAITING`.
   - `src/services/updateManager.ts` + `src/components/update/UpdatePromptModal.tsx`: supports optional & mandatory updates, version mismatch checks, offline detection, retry on failure, **defers optional updates during active matches (`/room/:code/*`)**, and preserves audio/theme/session preferences.

3. **Android App Experience (Honest Toolchain Audit):**
   - Local environment audit: `java`, `javac`, `keytool`, and `brew` are present, but **`gradle`, `adb`, `sdkmanager`, `ANDROID_HOME`, and `~/Library/Android/sdk` are NOT installed** — therefore no fake/unsigned `.apk` was fabricated.
   - Prepared `capacitor.config.ts` (`appId: com.yrsevra.secretagent`) and `docs/ANDROID_APP_AND_UPDATES.md` covering both Google Play In-App Updates and direct-APK verification (package ID, signing cert consistency, HTTPS + SHA-256, Android user confirmation requirement).
   - `AndroidDownloadSection.tsx` dynamically reads `version.json` `androidApk`: shows live Standalone Android PWA install today, and automatically switches to a verified **`DOWNLOAD APK`** button once a real signed HTTPS APK URL is published.

4. **5.25-Minute Hindi Gameplay Masterclass Video & Deliverables:**
   - Rendered via reproducible `scripts/generate-hindi-masterclass.mjs` (10 scenes, real v0.5.0 Warm-Ivory UI screenshots, `Lekha hi_IN` narration, crisp Devanagari captions, detective clue-comparison cards, original Python-synthesized light-spy soundtrack):
     - Video: `public/videos/secret-agent-hindi-masterclass.mp4` (`1920×1080`, 24 fps H.264/AAC, `314.85s` / **5.25 min**, **`7.23 MB`**, live `accept-ranges: bytes` streaming!)
     - WebVTT captions: `public/videos/subtitles-hi.vtt`
     - SRT subtitles: `video-tutorial/subtitles-hi.srt`
     - Thumbnail: `public/tutorial/masterclass-thumbnail.jpg` (`1280×720`)
     - Exact chapters: `src/config/videoChapters.json`
     - Description & README: `video-tutorial/video-description.md`, `video-tutorial/README.md`
     - All 10 real light-theme screenshots refreshed in `public/tutorial/01-home.jpg`–`10-practice.jpg`.

5. **In-Game Chaptered Video Player (`HindiVideoPlayerModal.tsx`):**
   - Features: play/pause, fullscreen, mute/unmute, Hindi WebVTT captions (`CC`), playback speed (`0.75×`–`2×`), **resume watching** (`localStorage`), and chapter jump pills.
   - Accessible from Homepage Hero, Welcome Banner, `HowToPlay.tsx`, Lobby Quick Guide, and live-game `GameHelpSheet.tsx`.

6. **Playgama Packaging & Security:**
   - Excluded large `/videos/` directory from Playgama ZIP so `releases/secret-agent-playgama.zip` stays ultra-lean (**`781.11 KB`**, 23 clean files, `index.html` at root). **Not uploaded.** Live ads remain disabled.
   - Backend (Netlify Functions, Netlify Blobs, auth, scoring, voting privacy, Duel Mode) preserved untouched.

---

## Verification Results

| Check | Result | Notes |
| --- | --- | --- |
| `npm test` | **PASS** | **19 / 19** unit & contract suites (including `v05ReleaseTest` 21/21) |
| `npm run lint` | **PASS** | 0 errors, 0 warnings |
| `npm run build` | **PASS** | `dist/assets/index-CwNKoAOD.js` 516.31 kB (gzip 130.08 kB) |
| `npm run package:playgama` | **PASS** | `781.11 KB`, 23 clean files, `index.html` at root |
| `git diff --check` | **PASS** | Clean |
| Playwright E2E | **PASS** | Full run: 22/24; after 2 test-assertion updates (`CONTINUE GAME` label + `expect.poll` for 220 ms color transition), targeted rerun passed **6/6** → **24/24 green** |
| `ffprobe` MP4 check | **PASS** | `1920×1080`, 24 fps H.264 + 44.1 kHz stereo AAC, `314.85s`, `7.23 MB` |
| Live asset & streaming | **PASS** | `GET /`, `/version.json`, `/sw.js`, `/icons/icon-192.png`, `/tutorial/masterclass-thumbnail.jpg`, `/videos/subtitles-hi.vtt` → `200`; `HEAD /videos/secret-agent-hindi-masterclass.mp4` → `200` (`accept-ranges: bytes`) |
| Live CORS & Blobs | **PASS** | Allowed `404 ROOM_NOT_FOUND` (exact ACAO + `Vary: Origin`), disallowed `403 ORIGIN_FORBIDDEN` |
| Live 2-browser smoke (`4RKJ6K`) | **PASS** | Desktop + mobile `390/390` overflow-free, Role Reveal (1 Agent / 1 Imposter), zero private leaks, zero `pageErrors`/`5xx`, cleanup sent |
