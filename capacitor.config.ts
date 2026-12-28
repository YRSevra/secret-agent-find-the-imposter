/**
 * Capacitor Native Android Configuration (v0.5.1)
 *
 * Package ID: com.yrsevra.secretagent
 * Loads the live HTTPS production site so CORS & backend security remain
 * identical to the web app (zero weakening of ALLOWED_ORIGINS / Netlify Blobs).
 * Bundles `public/offline.html` for graceful offline launch handling.
 * Do NOT commit signing keystores, passwords, or private keys.
 */
const config = {
  appId: 'com.yrsevra.secretagent',
  appName: 'Secret Agent',
  webDir: 'dist',
  server: {
    url: 'https://secret-agent-find-the-imposter.netlify.app',
    androidScheme: 'https',
    cleartext: false,
    errorPath: 'offline.html',
    allowNavigation: ['secret-agent-find-the-imposter.netlify.app'],
  },
  android: {
    backgroundColor: '#FBF8F3',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      backgroundColor: '#FBF8F3',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#FBF8F3',
    },
  },
};

export default config;
