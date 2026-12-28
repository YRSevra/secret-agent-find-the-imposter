# SECRET AGENT `v0.5.1` — SIGNED ANDROID APK RELEASE REPORT

**Date:** December 28, 2026  
**Production Website:** https://secret-agent-find-the-imposter.netlify.app/  
**Signed APK GitHub Release:** https://github.com/YRSevra/secret-agent-find-the-imposter/releases/tag/v0.5.1  
**Direct APK Download URL:** https://github.com/YRSevra/secret-agent-find-the-imposter/releases/download/v0.5.1/secret-agent-v0.5.1.apk  
**Commit SHA:** `116604f` (`116604ff452a3ef718aff2b20639b4a0744941f7` on `main`)  
**Netlify Deploy ID:** `6b31d5e9f0ac577e72e54f62` (`Published` Dec 28, 2026 at 8:52 AM GMT+5:30)  
**Rollback Release (`v0.5.0`):** Commit `8f3e8d0`, Netlify Deploy ID `6b312d0f27ce0f6f82c3d607`

---

## 1. Installed Toolchain & Build Setup
- **Java:** Prebuilt Eclipse **Temurin JDK 21.0.13.1 LTS** (`/Users/onlymec/.local/jdks/temurin-21/Contents/Home`)
- **Android SDK CLI:** `android-commandlinetools` via Homebrew (`/usr/local/share/android-commandlinetools`)
- **Android SDK Packages (`/Users/onlymec/.local/android-sdk`):** `platform-tools` (`adb`), `platforms/android-37.0`, `build-tools/36.0.0`, `build-tools/37.0.0`
- **Gradle Wrapper:** `gradle-9.8.2`
- **Capacitor:** `@capacitor/core`, `@capacitor/android`, `@capacitor/cli`
- **Architecture Decision:** Capacitor loads `https://secret-agent-find-the-imposter.netlify.app` over HTTPS (`cleartext: false`, `allowNavigation: ['secret-agent-find-the-imposter.netlify.app']`) with bundled `public/offline.html` fallback (`errorPath: 'offline.html'`). This preserves **100% of existing Netlify Functions, Netlify Blobs, and strict `ALLOWED_ORIGINS` security** with zero backend changes.

---

## 2. Cryptographic & Package Verification

| Field | Verified Value |
| --- | --- |
| **Local Archive Copy** | `releases/secret-agent-v0.5.1.apk` (gitignored) |
| **File Size** | **`1.9 MB`** (`1,939 KB`, R8 minified) |
| **Package ID (`applicationId`)** | `com.yrsevra.secretagent` |
| **Version** | `versionCode 51` / `versionName 0.5.1` |
| **App Label** | `Secret Agent` |
| **Launch Activity** | `com.yrsevra.secretagent.MainActivity` (portrait-locked) |
| **SDK Levels** | `minSdkVersion 26` (Android 8.0+) / `targetSdkVersion 37` |
| **Permissions** | `INTERNET`, `ACCESS_NETWORK_STATE`, `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` |
| **Signature Verification** | **`Verifies`** (`APK Signature Scheme v2: true`, 1 signer, RSA-2048) |
| **Signer DN** | `CN=Secret Agent Game, OU=Mobile, O=YRSevra, L=India, C=IN` |
| **Certificate SHA-256** | `535b712866fc57b68f86c0d4967444e26a459a42131ba44351be3c44f35f0220` |
| **APK File SHA-256 (Local & GitHub Release)** | `3ce222cf741028a9754fb143522a927d4d8d6661978e8f8799fc91e0d13771ac` |

### Signing Security
- Private keystore stored **outside the repository** at:
  `/Users/onlymec/.local/secret-agent-signing/secret-agent-release.jks` (`chmod 600`)
- Signing credentials stored **only** in gitignored `android/keystore.properties` (`chmod 600`).
- **CRITICAL:** Back up `secret-agent-release.jks` and `android/keystore.properties` privately! Losing this keystore prevents signing future APK upgrades over `v0.5.1`. Never commit, email, or share them.
- Git status verified clean: zero `.jks`, `keystore.properties`, `local.properties`, or `.apk` files committed.

---

## 3. Native Android Features Implemented
- Portrait-locked `MainActivity` with Warm-Ivory (`#FBF8F3`) edge-to-edge status & navigation bars (`WindowInsetsControllerCompat`).
- Hardware **Back Button** handler (`OnBackPressedCallback`: navigates back inside WebView history, or minimizes cleanly at root).
- Branded Warm-Ivory splash screen (`drawable/splash.png`) & full mipmap icon set (`mdpi`–`xxxhdpi`, standard, round, adaptive foreground).
- Offline fallback page (`public/offline.html`) with retry button.
- Strict HTTPS-only (`usesCleartextTraffic="false"`).
- `videos/` excluded from APK payload so the APK stays **1.9 MB** while streaming the 5.25-min Hindi Masterclass video directly from Netlify.

---

## 4. Verification Results

| Check | Result |
| --- | --- |
| `./gradlew assembleRelease` | **PASS** (`BUILD SUCCESSFUL`, 81 tasks) |
| `apksigner verify --verbose --print-certs` | **PASS** (`Verifies`, v2 scheme, RSA-2048) |
| `aapt2 dump badging` | **PASS** (`com.yrsevra.secretagent`, `v0.5.1` / `51`, minimal perms) |
| GitHub Release public download SHA-256 | **PASS** (exact match `3ce222cf...3771ac`) |
| `npm run test:v05` | **PASS** (`21/21`) |
| `npm run lint` | **PASS** (`0 errors, 0 warnings` after ignoring `android/` build intermediates) |
| `npm run build` | **PASS** (`dist/assets/index-DC93j-r8.js`, `516.45 kB`) |
| `npm run package:playgama` | **PASS** (`782.29 KB`, 24 clean files — **NOT uploaded**) |
| Playwright `v05-redesign-update-video.spec.ts` | **PASS** (`3/3`) |
| Live `GET /version.json`, `/offline.html` | **PASS** (`200`, `androidApk.available: true`) |
| Live CORS & Blobs | **PASS** (`404 ROOM_NOT_FOUND`, exact ACAO) |
| **Physical Android / ADB device test** | **PENDING** (`adb devices -l` returned empty — no device connected) |

---

## 5. Manual Android Device Test Checklist (Required Before Wide Sharing)
Because no physical Android device is attached to this Mac, install on your Android phone and verify:
- [ ] Open https://secret-agent-find-the-imposter.netlify.app/ → scroll to **Play Secret Agent on Android** → tap **`DOWNLOAD APK`** (`1.9 MB`, Android 8.0+).
- [ ] Allow browser install confirmation → install **Secret Agent** (verify spy fedora icon & warm-ivory splash screen).
- [ ] Launch offline once → confirm branded offline retry screen appears instead of raw WebView error.
- [ ] Connect internet → test Create Room + Join Room from a second phone → full round (Role Reveal, Discussion, Voting, Results, Rematch).
- [ ] Verify audio/SFX, theme toggle, Hindi Masterclass video playback, and Android **Back** button navigation.
- [ ] Verify the existing Chrome PWA continues working normally alongside the APK.

## 6. Native Update Strategy & Limitations
- Direct APK updates require user confirmation by Android OS (never silent install).
- Future APK updates must keep `packageId: com.yrsevra.secretagent`, increment `versionCode`, and be signed with the **same** private keystore (`secret-agent-release.jks`).
- Web/UI/tutorial updates shipped to Netlify appear **automatically** inside the installed APK immediately (because Capacitor loads the live HTTPS app).
