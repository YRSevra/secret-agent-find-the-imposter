# Android App Packaging & Native Update Strategy (`v0.5.0`)

## Current Build Environment Audit (Honest Status)
Checked locally on December 27, 2026:
- **Present:** `/usr/bin/java`, `/usr/bin/javac`, `/usr/bin/keytool`, Homebrew (`/usr/local/bin/brew`)
- **Missing (required to compile/sign a real `.apk`):** `gradle`, `adb`, `sdkmanager`, `ANDROID_HOME`, `~/Library/Android/sdk` (Android Studio / Android SDK Command-line Tools).

Because we **never** ship unsigned/debug APKs or fake download links, `public/version.json` keeps:
```json
"androidApk": {
  "available": false,
  "url": null
}
```
Meanwhile, the website offers the **working Standalone Android Web App (PWA)** with crisp PNG icons (`192×192`, `512×512`, `maskable`).

---

## How to Build the Real Signed Release APK (Once Android Studio / SDK Is Installed)
1. Install **Android Studio** (or `brew install --cask android-commandlinetools` + `gradle`).
2. Add Capacitor:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   ```
3. Build the web app and sync (uses the prepared [`capacitor.config.ts`](../capacitor.config.ts) with `appId: com.yrsevra.secretagent`):
   ```bash
   npm run build
   npx cap sync android
   ```
4. Create a **private** release keystore (NEVER commit to Git!):
   ```bash
   keytool -genkey -v -keystore secret-agent-release.jks -alias secret-agent -keyalg RSA -keysize 2048 -validity 10000
   ```
5. Open Android Studio (`npx cap open android`) → **Build → Generate Signed App Bundle / APK → APK (release)**.
6. Compute SHA-256 of the signed APK:
   ```bash
   shasum -a 256 app-release.apk
   ```
7. Upload the signed APK to HTTPS hosting (e.g., GitHub Releases) and update `public/version.json`:
   ```json
   "androidApk": {
     "available": true,
     "url": "https://github.com/YRSevra/secret-agent-find-the-imposter/releases/download/v0.5.0/secret-agent-v0.5.0.apk",
     "version": "0.5.0",
     "sizeLabel": "~4.8 MB",
     "minAndroid": "Android 8.0+",
     "sha256": "<computed-sha256>",
     "packageId": "com.yrsevra.secretagent"
   }
   ```
   The website's Android section **automatically switches** to a real verified **`DOWNLOAD APK`** button once `available: true` and an HTTPS `url` are set!

---

## Native Android Update Strategy (Separate from PWA!)
- **If distributed on Google Play Store:** Use the official **Google Play In-App Updates API** (`IMMEDIATE` for mandatory releases, `FLEXIBLE` for optional releases).
- **If distributed via direct signed APK:**
  1. App checks `https://secret-agent-find-the-imposter.netlify.app/version.json` on startup.
  2. Compares installed `versionName` / `versionCode` against `androidApk.version` and `minimumSupportedVersion`.
  3. Verifies:
     - Same `packageId` (`com.yrsevra.secretagent`)
     - Same release signing certificate (Android automatically rejects mismatched signatures!)
     - HTTPS download URL + SHA-256 checksum
  4. Opens the verified APK via Android's `FileProvider` package installer prompt.
  5. **Important:** Android always requires explicit user confirmation to install/update a direct APK — no legitimate app can silently install itself without OS confirmation.

## Back-Button & Fullscreen Behavior
When Capacitor is added, wire `@capacitor/app`'s `backButton` listener to navigate back cleanly inside React Router and prompt confirmation before leaving an active `/room/:code/*` match.
