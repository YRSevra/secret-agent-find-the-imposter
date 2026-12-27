import React, { useEffect, useState } from 'react';
import { Smartphone, Download, CheckCircle2, Info, ShieldCheck, ExternalLink } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { updateManager, type UpdateState } from '../../services/updateManager';
import { APP_VERSION, isSafeReleaseUrl } from '../../config/release';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Android App Download / Install Section.
 * - Reads `public/version.json` via `updateManager`:
 *   - When `androidApk.available === true` and `url` is valid HTTPS, displays a
 *     real signed `DOWNLOAD APK` button with version, size, and Android requirement.
 *   - Otherwise honestly offers the live Standalone Android Web App (PWA) installer
 *     and never links to a fake or unsigned APK.
 */
export const AndroidDownloadSection: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState>(() => updateManager.getState());

  useEffect(() => {
    const unsub = updateManager.subscribe(setUpdateState);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      unsub();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const apk = updateState.manifest.androidApk;
  const hasSignedApk = Boolean(apk.available && apk.url && isSafeReleaseUrl(apk.url));

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setDeferredPrompt(null);
      return;
    }
    setShowInstructions(true);
  };

  return (
    <section id="android-app" className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <Card
        variant="default"
        withReticle
        className="p-6 sm:p-10 border-agency-border bg-agency-card shadow-card-soft"
      >
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
          <div className="lg:col-span-3 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="classified" size="md" withDot>
                {hasSignedApk ? 'SIGNED APK READY' : 'ANDROID PWA READY'}
              </Badge>
              <Badge variant="neutral" size="md">
                {hasSignedApk ? 'DIRECT INSTALL' : 'AUTO-UPDATING WEB APP'}
              </Badge>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-black text-agency-text tracking-tight">
              Play <span className="text-agency-accent">Secret Agent</span> on Android
            </h2>

            <p className="text-sm text-agency-muted leading-relaxed">
              {hasSignedApk
                ? 'Download the signed Android APK below with live online multiplayer, audio, and portrait-first game controls.'
                : 'Install Secret Agent straight from Chrome as a full-screen standalone Android app. It updates automatically without reinstalling!'}
            </p>

            {/* Honest app specs */}
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-agency-bgSecondary border border-agency-border">
                <div className="text-[10px] font-mono text-agency-muted">VERSION</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-agency-text">
                  v{hasSignedApk && apk.version ? apk.version : APP_VERSION}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-agency-bgSecondary border border-agency-border">
                <div className="text-[10px] font-mono text-agency-muted">SIZE</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-agency-accent">
                  {hasSignedApk && apk.sizeLabel ? apk.sizeLabel : '~550 KB'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-agency-bgSecondary border border-agency-border">
                <div className="text-[10px] font-mono text-agency-muted">MINIMUM</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-agency-text">
                  {apk.minAndroid || 'Android 8.0+'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {hasSignedApk && apk.url ? (
                <a href={apk.url} target="_blank" rel="noopener noreferrer">
                  <Button
                    variant="primary"
                    size="lg"
                    leftIcon={<Download className="w-4 h-4" />}
                    rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    DOWNLOAD APK
                  </Button>
                </a>
              ) : installed ? (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-agency-accent/10 border border-agency-accent/40 text-agency-accent text-xs font-mono font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  APP INSTALLED ON THIS DEVICE
                </div>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  leftIcon={
                    deferredPrompt ? (
                      <Download className="w-4 h-4" />
                    ) : (
                      <Smartphone className="w-4 h-4" />
                    )
                  }
                  onClick={handleInstallClick}
                >
                  DOWNLOAD FOR ANDROID
                </Button>
              )}

              <Button
                variant="secondary"
                size="md"
                leftIcon={<Info className="w-4 h-4 text-agency-accent" />}
                onClick={() => setShowInstructions((v) => !v)}
              >
                {showInstructions ? 'HIDE STEPS' : 'INSTALL STEPS'}
              </Button>
            </div>

            <div className="flex items-start gap-2 text-[11px] text-agency-muted pt-1 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-agency-accent shrink-0 mt-0.5" />
              <span>
                {hasSignedApk
                  ? 'Verify package ID com.yrsevra.secretagent. Android will always ask confirmation before installing or updating.'
                  : 'This build is a standalone Android PWA (not a signed .apk). Native APK compilation requires Android SDK/Gradle on the build machine — we never publish fake or unsigned APK links.'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div
              className={`rounded-xl border border-agency-border bg-agency-bgSecondary p-5 space-y-3 transition-all ${
                showInstructions ? 'ring-2 ring-agency-accent/35' : ''
              }`}
            >
              <div className="text-xs font-mono font-bold text-agency-accent uppercase tracking-wider">
                3-Step Android Install (Hindi / EN)
              </div>
              <ol className="space-y-3 text-xs text-agency-muted leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded bg-agency-accent/15 border border-agency-accent/30 text-agency-accent font-mono font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Android Chrome mein <strong className="text-agency-text">secret-agent-find-the-imposter.netlify.app</strong> kholein.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded bg-agency-accent/15 border border-agency-accent/30 text-agency-accent font-mono font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Top-right <strong className="text-agency-text">⋮ menu</strong> tap karein aur{' '}
                    <strong className="text-agency-text">“Install app”</strong> chunein.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded bg-agency-accent/15 border border-agency-accent/30 text-agency-accent font-mono font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Home screen se open karein — full-screen app aur smart auto-updates ready hain!
                  </span>
                </li>
              </ol>
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
};
