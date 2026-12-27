import React, { useEffect, useState } from 'react';
import { Smartphone, Download, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Honest Android App Install section.
 * - Uses real Web App Manifest install prompt (`beforeinstallprompt`) when supported.
 * - Provides clear 3-step Android Chrome home-screen install instructions otherwise.
 * - Never links to a nonexistent or fake `.apk` file; clearly notes native APK status.
 */
export const AndroidDownloadSection: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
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
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowInstructions(true);
  };

  return (
    <section id="android-app" className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <Card
        variant="interactive"
        withReticle
        className="p-6 sm:p-10 border-agency-accent/30 bg-gradient-to-br from-agency-card via-agency-surface/60 to-agency-bg"
      >
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
          <div className="lg:col-span-3 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="classified" size="md" withDot>
                ANDROID READY
              </Badge>
              <Badge variant="neutral" size="md">
                WEB APP (PWA) • NO PLAY STORE REQUIRED
              </Badge>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              PLAY <span className="text-agency-accent">SECRET AGENT</span> ON ANDROID
            </h2>

            <p className="text-sm text-agency-muted leading-relaxed">
              Install Secret Agent directly on your Android phone as a fast, full-screen app with
              live multiplayer, spy sound effects, and background music — zero bulky downloads.
            </p>

            {/* Honest app specs */}
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-lg bg-agency-bg/70 border border-agency-border">
                <div className="text-[10px] font-mono text-agency-muted">VERSION</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-white">v0.4.0</div>
              </div>
              <div className="p-3 rounded-lg bg-agency-bg/70 border border-agency-border">
                <div className="text-[10px] font-mono text-agency-muted">APP SIZE</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-agency-accent">~470 KB</div>
              </div>
              <div className="p-3 rounded-lg bg-agency-bg/70 border border-agency-border">
                <div className="text-[10px] font-mono text-agency-muted">REQUIREMENT</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-white">Android 8+</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {installed ? (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-agency-accent/15 border border-agency-accent/40 text-agency-accent text-xs font-mono font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  APP INSTALLED ON THIS DEVICE
                </div>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  leftIcon={deferredPrompt ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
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
                {showInstructions ? 'HIDE INSTALL GUIDE' : 'INSTALL STEPS'}
              </Button>
            </div>

            <div className="flex items-start gap-2 text-[11px] font-mono text-agency-muted pt-1">
              <ShieldCheck className="w-4 h-4 text-agency-accent shrink-0 mt-0.5" />
              <span>
                Signed standalone <strong className="text-white">.apk</strong> release build is
                pending Android SDK build environment setup (we never publish unsigned/debug APKs
                or broken download links). The installable Android Web App above works live right now.
              </span>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div
              className={`rounded-xl border border-agency-border bg-agency-bg/80 p-5 space-y-3 transition-all ${
                showInstructions ? 'ring-1 ring-agency-accent/40' : ''
              }`}
            >
              <div className="text-xs font-mono font-bold text-agency-accent uppercase tracking-wider">
                3-STEP ANDROID INSTALL (HINDI / EN)
              </div>
              <ol className="space-y-3 text-xs text-agency-muted leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded bg-agency-accent/15 border border-agency-accent/40 text-agency-accent font-mono font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Android Chrome mein <strong className="text-white">secret-agent-find-the-imposter.netlify.app</strong> open karein.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded bg-agency-accent/15 border border-agency-accent/40 text-agency-accent font-mono font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Top-right <strong className="text-white">⋮ menu</strong> tap karein aur{' '}
                    <strong className="text-white">“Install app” / “Add to Home screen”</strong> chunein.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded bg-agency-accent/15 border border-agency-accent/40 text-agency-accent font-mono font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Home screen se launch karein — full-screen app ki tarah multiplayer kheliye!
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
