/**
 * P0 Fix 09: Playgama Bridge v2 SDK Integration Layer
 *
 * Wraps the official `@playgama/bridge` (v2.5.3) runtime contract safely so:
 * - Gameplay logic stays completely decoupled from platform SDK APIs.
 * - Standalone browsers without `window.bridge` run with zero errors or delays.
 * - Initialization and `game_ready` notification are single-flight and StrictMode-safe.
 * - Pause/resume and audio state changes are deduplicated and never mutate server timers.
 * - Room authentication / session tokens are never exposed to the platform Bridge.
 * - Live advertisements are disabled by default (abstraction prepared only).
 *
 * Note: Imports only constants and types from `@playgama/bridge` so accessing the
 * service never triggers the default proxy's "runtime is not loaded" throw in
 * standalone browsers.
 */

import {
  BANNER_POSITION,
  BANNER_STATE,
  EVENT_NAME,
  INTERSTITIAL_STATE,
  PLATFORM_MESSAGE,
  REWARDED_STATE,
  VISIBILITY_STATE,
  type BannerPosition,
  type BannerState,
  type InterstitialState,
  type RewardedState,
} from '@playgama/bridge/constants';
import type { PlaygamaBridge, PlaygamaInitOptions } from '@playgama/bridge';

export type PlaygamaBridgeStatus =
  | 'idle'
  | 'initializing'
  | 'initialized'
  | 'unavailable'
  | 'failed';

export type PauseChangeListener = (isPaused: boolean) => void;
export type AudioChangeListener = (isEnabled: boolean) => void;

export interface PlatformPlayerCapabilities {
  isAvailable: boolean;
  isAuthorizationSupported: boolean;
  isAuthorized: boolean;
  isGuest: boolean;
  displayNameHint: string | null;
}

export interface AdCapabilities {
  isBannerSupported: boolean;
  isInterstitialSupported: boolean;
  isRewardedSupported: boolean;
  liveAdsEnabled: boolean;
}

export interface InterstitialResult {
  shown: boolean;
  state: InterstitialState | 'skipped';
  reason?: string;
}

export interface RewardedResult {
  shown: boolean;
  rewarded: boolean;
  state: RewardedState | 'skipped';
  reason?: string;
}

/**
 * Minimal runtime contract matching `@playgama/bridge@2.5.3` so tests can inject
 * deterministic mocks without mutating global window state.
 */
export type PlaygamaRuntime = Pick<
  PlaygamaBridge,
  'initialize' | 'setGameLoadingProgress' | 'isInitialized'
> & {
  platform: Pick<
    PlaygamaBridge['platform'],
    'id' | 'isAudioEnabled' | 'isPaused' | 'sendMessage' | 'on' | 'off'
  >;
  advertisement?: Pick<
    PlaygamaBridge['advertisement'],
    | 'isBannerSupported'
    | 'isInterstitialSupported'
    | 'isRewardedSupported'
    | 'bannerState'
    | 'interstitialState'
    | 'rewardedState'
    | 'showInterstitial'
    | 'showRewarded'
    | 'showBanner'
    | 'hideBanner'
    | 'on'
    | 'off'
  >;
  player?: Pick<
    PlaygamaBridge['player'],
    'isAuthorizationSupported' | 'isAuthorized' | 'isGuest' | 'name'
  >;
};

let status: PlaygamaBridgeStatus = 'idle';
let initPromise: Promise<PlaygamaBridgeStatus> | null = null;
let runtimeRef: PlaygamaRuntime | null = null;
let runtimeOverride: (() => PlaygamaRuntime | null) | null = null;
let gameReadySent = false;
let isPausedState = false;
let isAudioEnabledState = true;
let listenersAttached = false;
let liveAdsEnabled = false;
let adInFlight = false;

const pauseListeners = new Set<PauseChangeListener>();
const audioListeners = new Set<AudioChangeListener>();

let boundPlatformPauseHandler: ((paused: boolean) => void) | null = null;
let boundPlatformAudioHandler: ((enabled: boolean) => void) | null = null;
let boundVisibilityHandler: (() => void) | null = null;
let boundVisibilityChangeStateHandler: ((visibility: string) => void) | null = null;

function resolveGlobalRuntime(): PlaygamaRuntime | null {
  if (runtimeOverride) {
    return runtimeOverride();
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    bridge?: PlaygamaRuntime;
    playgamaBridge?: PlaygamaRuntime;
  };
  const candidate = win.bridge || win.playgamaBridge;
  if (!candidate || typeof candidate.initialize !== 'function') {
    return null;
  }
  return candidate;
}

function setPaused(nextPaused: boolean): void {
  const normalized = Boolean(nextPaused);
  if (normalized === isPausedState) return;
  isPausedState = normalized;
  pauseListeners.forEach((listener) => {
    try {
      listener(isPausedState);
    } catch {
      // Never allow subscriber errors to break lifecycle dispatch
    }
  });
}

function setAudioEnabled(nextEnabled: boolean): void {
  const normalized = Boolean(nextEnabled);
  if (normalized === isAudioEnabledState) return;
  isAudioEnabledState = normalized;
  audioListeners.forEach((listener) => {
    try {
      listener(isAudioEnabledState);
    } catch {
      // Never allow subscriber errors to break lifecycle dispatch
    }
  });
}

function attachLifecycleListeners(runtime: PlaygamaRuntime | null): void {
  if (listenersAttached) return;
  listenersAttached = true;

  if (runtime?.platform && typeof runtime.platform.on === 'function') {
    boundPlatformPauseHandler = (paused: boolean) => {
      setPaused(paused);
    };
    boundPlatformAudioHandler = (enabled: boolean) => {
      setAudioEnabled(enabled);
    };
    boundVisibilityChangeStateHandler = (visibility: string) => {
      setPaused(visibility === VISIBILITY_STATE.HIDDEN);
    };

    try {
      runtime.platform.on(EVENT_NAME.PAUSE_STATE_CHANGED, boundPlatformPauseHandler);
    } catch {
      // Unsupported event subscription; ignore safely
    }
    try {
      runtime.platform.on(EVENT_NAME.AUDIO_STATE_CHANGED, boundPlatformAudioHandler);
    } catch {
      // Unsupported event subscription; ignore safely
    }
    try {
      runtime.platform.on(
        EVENT_NAME.VISIBILITY_STATE_CHANGED,
        boundVisibilityChangeStateHandler
      );
    } catch {
      // Unsupported event subscription; ignore safely
    }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    boundVisibilityHandler = () => {
      const hidden = document.visibilityState === 'hidden';
      const platformPaused = Boolean(runtime?.platform?.isPaused);
      setPaused(hidden || platformPaused);
    };
    document.addEventListener('visibilitychange', boundVisibilityHandler);
  }
}

/**
 * Initialize the Playgama Bridge SDK exactly once (single-flight & StrictMode-safe).
 * Never throws; returns the resulting bridge status so standalone gameplay continues.
 */
export async function initializePlaygamaBridge(
  options?: PlaygamaInitOptions
): Promise<PlaygamaBridgeStatus> {
  if (status === 'initialized' || status === 'unavailable' || status === 'failed') {
    return status;
  }
  if (initPromise) {
    return initPromise;
  }

  status = 'initializing';
  initPromise = (async () => {
    const runtime = resolveGlobalRuntime();
    if (!runtime) {
      status = 'unavailable';
      isAudioEnabledState = true;
      isPausedState =
        typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false;
      attachLifecycleListeners(null);
      return status;
    }

    try {
      if (!runtime.isInitialized) {
        await runtime.initialize(options);
      }
      runtimeRef = runtime;
      status = 'initialized';

      if (typeof runtime.platform?.isAudioEnabled === 'boolean') {
        isAudioEnabledState = runtime.platform.isAudioEnabled;
      }
      if (typeof runtime.platform?.isPaused === 'boolean') {
        isPausedState = runtime.platform.isPaused;
      }

      attachLifecycleListeners(runtime);
      return status;
    } catch {
      runtimeRef = null;
      status = 'failed';
      isAudioEnabledState = true;
      isPausedState =
        typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false;
      attachLifecycleListeners(null);
      return status;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Send the official Playgama `game_ready` message at most once after initialization.
 */
export async function notifyGameReady(): Promise<boolean> {
  if (gameReadySent || status !== 'initialized' || !runtimeRef) {
    return false;
  }
  try {
    await runtimeRef.platform.sendMessage(PLATFORM_MESSAGE.GAME_READY);
    gameReadySent = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Report clamped asset loading progress (0–100) safely when the Bridge is active.
 */
export function reportLoadingProgress(percent: number): void {
  if (status !== 'initialized' || !runtimeRef) return;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  try {
    runtimeRef.setGameLoadingProgress(clamped);
  } catch {
    // Optional telemetry; never interrupt startup
  }
}

export function getPlaygamaBridgeStatus(): PlaygamaBridgeStatus {
  return status;
}

export function isPlaygamaBridgeInitialized(): boolean {
  return status === 'initialized' && runtimeRef !== null;
}

export function isGamePaused(): boolean {
  return isPausedState;
}

export function isPlatformAudioEnabled(): boolean {
  return isAudioEnabledState;
}

export function subscribePauseState(listener: PauseChangeListener): () => void {
  pauseListeners.add(listener);
  return () => {
    pauseListeners.delete(listener);
  };
}

export function subscribeAudioState(listener: AudioChangeListener): () => void {
  audioListeners.add(listener);
  return () => {
    audioListeners.delete(listener);
  };
}

/**
 * Read-only snapshot of optional platform player capabilities.
 * Strictly isolated from room authentication; never reads or exposes session tokens.
 */
export function getPlatformPlayerCapabilities(): PlatformPlayerCapabilities {
  if (status !== 'initialized' || !runtimeRef?.player) {
    return {
      isAvailable: false,
      isAuthorizationSupported: false,
      isAuthorized: false,
      isGuest: true,
      displayNameHint: null,
    };
  }
  return {
    isAvailable: true,
    isAuthorizationSupported: Boolean(runtimeRef.player.isAuthorizationSupported),
    isAuthorized: Boolean(runtimeRef.player.isAuthorized),
    isGuest: Boolean(runtimeRef.player.isGuest),
    displayNameHint: runtimeRef.player.name ?? null,
  };
}

export function getAdCapabilities(): AdCapabilities {
  const ads = status === 'initialized' ? runtimeRef?.advertisement : undefined;
  return {
    isBannerSupported: Boolean(ads?.isBannerSupported),
    isInterstitialSupported: Boolean(ads?.isInterstitialSupported),
    isRewardedSupported: Boolean(ads?.isRewardedSupported),
    liveAdsEnabled,
  };
}

/**
 * Safe interstitial ad wrapper (disabled by default until live monetization is approved).
 * Never throws or interrupts active gameplay when unavailable or failing.
 */
export function showInterstitialSafely(placement?: string): Promise<InterstitialResult> {
  if (!liveAdsEnabled) {
    return Promise.resolve({ shown: false, state: 'skipped', reason: 'LIVE_ADS_DISABLED' });
  }
  if (status !== 'initialized' || !runtimeRef?.advertisement) {
    return Promise.resolve({ shown: false, state: 'skipped', reason: 'BRIDGE_UNAVAILABLE' });
  }
  const ads = runtimeRef.advertisement;
  if (!ads.isInterstitialSupported) {
    return Promise.resolve({ shown: false, state: 'skipped', reason: 'NOT_SUPPORTED' });
  }
  if (adInFlight) {
    return Promise.resolve({ shown: false, state: 'skipped', reason: 'AD_IN_FLIGHT' });
  }

  adInFlight = true;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: InterstitialResult) => {
      if (settled) return;
      settled = true;
      adInFlight = false;
      try {
        ads.off(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState);
      } catch {
        // Ignore cleanup failure
      }
      resolve(result);
    };

    const onState = (state: InterstitialState) => {
      if (state === INTERSTITIAL_STATE.CLOSED) {
        finish({ shown: true, state });
      } else if (state === INTERSTITIAL_STATE.FAILED) {
        finish({ shown: false, state, reason: 'AD_FAILED' });
      }
    };

    try {
      ads.on(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, onState);
      ads.showInterstitial(placement ?? null);
    } catch {
      finish({ shown: false, state: INTERSTITIAL_STATE.FAILED, reason: 'AD_THROW' });
    }
  });
}

/**
 * Safe rewarded ad wrapper (disabled by default until live monetization is approved).
 * Grants `rewarded: true` strictly when state transitions to `REWARDED_STATE.REWARDED`.
 */
export function showRewardedSafely(placement?: string): Promise<RewardedResult> {
  if (!liveAdsEnabled) {
    return Promise.resolve({
      shown: false,
      rewarded: false,
      state: 'skipped',
      reason: 'LIVE_ADS_DISABLED',
    });
  }
  if (status !== 'initialized' || !runtimeRef?.advertisement) {
    return Promise.resolve({
      shown: false,
      rewarded: false,
      state: 'skipped',
      reason: 'BRIDGE_UNAVAILABLE',
    });
  }
  const ads = runtimeRef.advertisement;
  if (!ads.isRewardedSupported) {
    return Promise.resolve({
      shown: false,
      rewarded: false,
      state: 'skipped',
      reason: 'NOT_SUPPORTED',
    });
  }
  if (adInFlight) {
    return Promise.resolve({
      shown: false,
      rewarded: false,
      state: 'skipped',
      reason: 'AD_IN_FLIGHT',
    });
  }

  adInFlight = true;
  let rewardEarned = false;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: RewardedResult) => {
      if (settled) return;
      settled = true;
      adInFlight = false;
      try {
        ads.off(EVENT_NAME.REWARDED_STATE_CHANGED, onState);
      } catch {
        // Ignore cleanup failure
      }
      resolve(result);
    };

    const onState = (state: RewardedState) => {
      if (state === REWARDED_STATE.REWARDED) {
        rewardEarned = true;
      } else if (state === REWARDED_STATE.CLOSED) {
        finish({ shown: true, rewarded: rewardEarned, state });
      } else if (state === REWARDED_STATE.FAILED) {
        finish({ shown: false, rewarded: false, state, reason: 'AD_FAILED' });
      }
    };

    try {
      ads.on(EVENT_NAME.REWARDED_STATE_CHANGED, onState);
      ads.showRewarded(placement ?? null);
    } catch {
      finish({
        shown: false,
        rewarded: false,
        state: REWARDED_STATE.FAILED,
        reason: 'AD_THROW',
      });
    }
  });
}

export function showBannerSafely(
  position: BannerPosition = BANNER_POSITION.BOTTOM,
  placement?: string
): BannerState | 'skipped' {
  if (!liveAdsEnabled || status !== 'initialized' || !runtimeRef?.advertisement?.isBannerSupported) {
    return 'skipped';
  }
  try {
    runtimeRef.advertisement.showBanner(position, placement ?? null);
    return BANNER_STATE.LOADING;
  } catch {
    return BANNER_STATE.FAILED;
  }
}

export function hideBannerSafely(): void {
  if (status !== 'initialized' || !runtimeRef?.advertisement?.isBannerSupported) return;
  try {
    runtimeRef.advertisement.hideBanner();
  } catch {
    // Safe no-op
  }
}

/**
 * Detach all platform and document lifecycle listeners cleanly.
 */
export function cleanupPlaygamaBridge(): void {
  if (runtimeRef?.platform && typeof runtimeRef.platform.off === 'function') {
    if (boundPlatformPauseHandler) {
      try {
        runtimeRef.platform.off(EVENT_NAME.PAUSE_STATE_CHANGED, boundPlatformPauseHandler);
      } catch {
        // Ignore unsubscribe failure
      }
    }
    if (boundPlatformAudioHandler) {
      try {
        runtimeRef.platform.off(EVENT_NAME.AUDIO_STATE_CHANGED, boundPlatformAudioHandler);
      } catch {
        // Ignore unsubscribe failure
      }
    }
    if (boundVisibilityChangeStateHandler) {
      try {
        runtimeRef.platform.off(
          EVENT_NAME.VISIBILITY_STATE_CHANGED,
          boundVisibilityChangeStateHandler
        );
      } catch {
        // Ignore unsubscribe failure
      }
    }
  }

  if (
    boundVisibilityHandler &&
    typeof document !== 'undefined' &&
    typeof document.removeEventListener === 'function'
  ) {
    document.removeEventListener('visibilitychange', boundVisibilityHandler);
  }

  boundPlatformPauseHandler = null;
  boundPlatformAudioHandler = null;
  boundVisibilityChangeStateHandler = null;
  boundVisibilityHandler = null;
  listenersAttached = false;
}

/**
 * Test configuration helpers (not used in production gameplay).
 */
export function __configurePlaygamaForTests(options: {
  runtime?: (() => PlaygamaRuntime | null) | null;
  liveAdsEnabled?: boolean;
}): void {
  if ('runtime' in options) {
    runtimeOverride = options.runtime ?? null;
  }
  if (typeof options.liveAdsEnabled === 'boolean') {
    liveAdsEnabled = options.liveAdsEnabled;
  }
}

export function __resetPlaygamaForTests(): void {
  cleanupPlaygamaBridge();
  status = 'idle';
  initPromise = null;
  runtimeRef = null;
  runtimeOverride = null;
  gameReadySent = false;
  isPausedState = false;
  isAudioEnabledState = true;
  liveAdsEnabled = false;
  adInFlight = false;
  pauseListeners.clear();
  audioListeners.clear();
}
