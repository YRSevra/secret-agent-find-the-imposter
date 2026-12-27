/**
 * Smart PWA Update Manager
 *
 * - Polls `/version.json` with `cache: 'no-store'` safely.
 * - Registers `/sw.js` in production web/PWA builds (skipped cleanly in local dev & Playgama iframe).
 * - Never interrupts an active multiplayer match unless `mandatoryUpdate` is true
 *   or the installed version falls below `minimumSupportedVersion`.
 * - Preserves compatible user preferences (`localStorage`) & session data across reload.
 */

import {
  APP_VERSION,
  compareSemver,
  DEFAULT_RELEASE_MANIFEST,
  isSafeReleaseUrl,
  type ReleaseManifest,
} from '../config/release';

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'updating' | 'error' | 'offline';
  manifest: ReleaseManifest;
  updateAvailable: boolean;
  mandatory: boolean;
  deferredForActiveMatch: boolean;
  swWaiting: boolean;
  errorMessage: string | null;
}

const DISMISS_KEY = 'secret_agent_dismissed_update_version';
const CHECK_INTERVAL_MS = 10 * 60 * 1000;

type Listener = (state: UpdateState) => void;

class SmartUpdateManager {
  private state: UpdateState = {
    status: 'idle',
    manifest: DEFAULT_RELEASE_MANIFEST,
    updateAvailable: false,
    mandatory: false,
    deferredForActiveMatch: false,
    swWaiting: false,
    errorMessage: null,
  };
  private listeners = new Set<Listener>();
  private registration: ServiceWorkerRegistration | null = null;
  private initialized = false;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private isInMatch = false;

  getState(): UpdateState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private emit(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  setActiveMatch(inMatch: boolean): void {
    this.isInMatch = inMatch;
    if (!inMatch && this.state.deferredForActiveMatch && this.state.updateAvailable) {
      this.emit({ deferredForActiveMatch: false });
    }
  }

  isDismissed(version: string): boolean {
    try {
      return localStorage.getItem(DISMISS_KEY) === version;
    } catch {
      return false;
    }
  }

  dismissOptionalUpdate(): void {
    if (this.state.mandatory) return;
    try {
      localStorage.setItem(DISMISS_KEY, this.state.manifest.latestVersion);
    } catch {
      // ignore storage failures
    }
    this.emit({ deferredForActiveMatch: true });
  }

  private shouldEnableServiceWorker(): boolean {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
    if (import.meta.env.DEV) return false;
    if (import.meta.env.VITE_ROUTER_MODE === 'hash') return false; // Playgama iframe builds
    return window.location.protocol === 'https:' || window.location.hostname === 'localhost';
  }

  async init(): Promise<void> {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    if (this.shouldEnableServiceWorker()) {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        this.registration = reg;

        if (reg.waiting) {
          this.handleWaitingWorker();
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              this.handleWaitingWorker();
            }
          });
        });
      } catch {
        // Non-fatal: app keeps working without SW
      }
    }

    await this.checkForUpdate();
    this.intervalId = setInterval(() => {
      void this.checkForUpdate();
    }, CHECK_INTERVAL_MS);

    window.addEventListener('online', () => {
      void this.checkForUpdate();
    });
  }

  destroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private handleWaitingWorker(): void {
    this.emit({
      swWaiting: true,
      updateAvailable: true,
      status: 'available',
      deferredForActiveMatch: this.isInMatch && !this.state.mandatory,
    });
  }

  async checkForUpdate(): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.emit({ status: 'offline', errorMessage: null });
      return;
    }

    this.emit({ status: 'checking', errorMessage: null });
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        this.emit({ status: 'idle' });
        return;
      }
      const data = (await res.json()) as Partial<ReleaseManifest>;
      const merged: ReleaseManifest = {
        ...DEFAULT_RELEASE_MANIFEST,
        ...data,
        releaseNotes: Array.isArray(data.releaseNotes)
          ? data.releaseNotes.filter((x) => typeof x === 'string').slice(0, 8)
          : DEFAULT_RELEASE_MANIFEST.releaseNotes,
        androidApk: {
          ...DEFAULT_RELEASE_MANIFEST.androidApk,
          ...(data.androidApk || {}),
        },
      };

      // Never trust unsafe external URLs
      if (!isSafeReleaseUrl(merged.updateUrl)) {
        merged.updateUrl = DEFAULT_RELEASE_MANIFEST.updateUrl;
      }
      if (!isSafeReleaseUrl(merged.androidApk.url)) {
        merged.androidApk.available = false;
        merged.androidApk.url = null;
      }

      const hasNewer = compareSemver(merged.latestVersion, APP_VERSION) > 0;
      const belowMin = compareSemver(APP_VERSION, merged.minimumSupportedVersion) < 0;
      const isMandatory = belowMin || (hasNewer && Boolean(merged.mandatoryUpdate));
      const updateAvailable = hasNewer || belowMin || this.state.swWaiting;
      const dismissed = !isMandatory && this.isDismissed(merged.latestVersion);

      this.emit({
        manifest: merged,
        updateAvailable,
        mandatory: isMandatory,
        deferredForActiveMatch: dismissed || (!isMandatory && this.isInMatch),
        status: updateAvailable ? 'available' : 'idle',
        errorMessage: null,
      });

      if (updateAvailable && this.registration) {
        void this.registration.update().catch(() => undefined);
      }
    } catch {
      this.emit({
        status: navigator.onLine === false ? 'offline' : 'idle',
        errorMessage: null,
      });
    }
  }

  async applyUpdate(): Promise<void> {
    this.emit({ status: 'updating', errorMessage: null });
    try {
      // Trigger waiting SW activation safely before reloading
      if (this.registration?.waiting) {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(() => resolve(), 2500);
          const onChange = () => {
            clearTimeout(timeout);
            navigator.serviceWorker.removeEventListener('controllerchange', onChange);
            resolve();
          };
          navigator.serviceWorker.addEventListener('controllerchange', onChange);
          this.registration!.waiting!.postMessage({ type: 'SKIP_WAITING' });
        });
      } else if (this.registration) {
        await this.registration.update();
      }

      // Clear old caches while keeping localStorage preferences & sessions intact
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('secret-agent-'))
            .map((k) => caches.delete(k))
        );
      }

      try {
        localStorage.removeItem(DISMISS_KEY);
      } catch {
        // ignore
      }

      window.location.reload();
    } catch {
      this.emit({
        status: 'error',
        errorMessage: 'Update download failed. Check your connection and tap Retry.',
      });
    }
  }
}

export const updateManager = new SmartUpdateManager();
