/**
 * Capacitor Native Android Configuration (Ready for Android Studio / SDK builds)
 *
 * Package ID: com.yrsevra.secretagent
 * Server URL: loads the live production backend safely via HTTPS.
 * Do NOT commit signing keystores, passwords, or service credentials.
 */
const config = {
  appId: 'com.yrsevra.secretagent',
  appName: 'Secret Agent',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#FBF8F3',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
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
