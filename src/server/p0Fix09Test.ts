/**
 * P0 Fix 09 Regression Suite: Playgama Bridge v2 SDK Wrapper
 *
 * Uses deterministic mocks implementing the official `@playgama/bridge@2.5.3`
 * contract. NOTE: Mocked tests verify wrapper logic and fallbacks only — they
 * do NOT verify live Playgama hosting or real platform monetization.
 */

import {
  EVENT_NAME,
  INTERSTITIAL_STATE,
  PLATFORM_MESSAGE,
  REWARDED_STATE,
} from '@playgama/bridge/constants';
import {
  __configurePlaygamaForTests,
  __resetPlaygamaForTests,
  cleanupPlaygamaBridge,
  getAdCapabilities,
  getPlatformPlayerCapabilities,
  getPlaygamaBridgeStatus,
  initializePlaygamaBridge,
  isGamePaused,
  isPlatformAudioEnabled,
  notifyGameReady,
  reportLoadingProgress,
  showInterstitialSafely,
  showRewardedSafely,
  subscribeAudioState,
  subscribePauseState,
  type PlaygamaRuntime,
} from '../services/playgamaBridge';
import { RoomManager } from './roomManager';
import { RoomStorage } from './storage';
import type { ApiResponse, RoomSessionResult } from '../types/game';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string): void {
  if (condition) {
    console.log(`✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${label}`);
    failed++;
  }
}

interface MockBridgeHandle {
  runtime: PlaygamaRuntime;
  emitPlatform: (event: string, value: unknown) => void;
  emitAd: (event: string, value: unknown) => void;
  initCalls: () => number;
  messages: string[];
  progressUpdates: number[];
  platformListenerCount: (event: string) => number;
  adListenerCount: (event: string) => number;
  triggerInterstitial?: () => void;
  triggerRewarded?: () => void;
}

function createMockBridge(options?: {
  failInit?: boolean;
  audioEnabled?: boolean;
  paused?: boolean;
  interstitialSupported?: boolean;
  rewardedSupported?: boolean;
  bannerSupported?: boolean;
  onShowInterstitial?: () => void;
  onShowRewarded?: () => void;
}): MockBridgeHandle {
  const platformListeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const adListeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const messages: string[] = [];
  const progressUpdates: number[] = [];
  let initCount = 0;
  let initialized = false;

  const add = (
    map: Map<string, Set<(...args: unknown[]) => void>>,
    event: string,
    cb: (...args: unknown[]) => void
  ) => {
    if (!map.has(event)) map.set(event, new Set());
    map.get(event)!.add(cb);
  };
  const remove = (
    map: Map<string, Set<(...args: unknown[]) => void>>,
    event: string,
    cb?: (...args: unknown[]) => void
  ) => {
    if (!cb) {
      map.delete(event);
      return;
    }
    map.get(event)?.delete(cb);
  };
  const emit = (
    map: Map<string, Set<(...args: unknown[]) => void>>,
    event: string,
    value: unknown
  ) => {
    map.get(event)?.forEach((cb) => cb(value));
  };

  const runtime: PlaygamaRuntime = {
    get isInitialized() {
      return initialized;
    },
    async initialize() {
      initCount++;
      await new Promise((r) => setTimeout(r, 10));
      if (options?.failInit) {
        throw new Error('Mock init failure');
      }
      initialized = true;
    },
    setGameLoadingProgress(percent: number) {
      progressUpdates.push(percent);
    },
    platform: {
      id: 'mock',
      isAudioEnabled: options?.audioEnabled ?? true,
      isPaused: options?.paused ?? false,
      async sendMessage(message: string) {
        messages.push(message);
      },
      on(event: string, cb: (...args: unknown[]) => void) {
        add(platformListeners, event, cb);
      },
      off(event: string, cb?: (...args: unknown[]) => void) {
        remove(platformListeners, event, cb);
      },
    },
    advertisement: {
      isBannerSupported: options?.bannerSupported ?? false,
      isInterstitialSupported: options?.interstitialSupported ?? true,
      isRewardedSupported: options?.rewardedSupported ?? true,
      bannerState: 'hidden',
      interstitialState: 'closed',
      rewardedState: 'closed',
      showInterstitial() {
        options?.onShowInterstitial?.();
      },
      showRewarded() {
        options?.onShowRewarded?.();
      },
      showBanner() {},
      hideBanner() {},
      on(event: string, cb: (...args: unknown[]) => void) {
        add(adListeners, event, cb);
      },
      off(event: string, cb?: (...args: unknown[]) => void) {
        remove(adListeners, event, cb);
      },
    },
    player: {
      isAuthorizationSupported: true,
      isAuthorized: false,
      isGuest: true,
      name: 'PlaygamaGuest',
    },
  };

  return {
    runtime,
    emitPlatform: (e, v) => emit(platformListeners, e, v),
    emitAd: (e, v) => emit(adListeners, e, v),
    initCalls: () => initCount,
    messages,
    progressUpdates,
    platformListenerCount: (e) => platformListeners.get(e)?.size ?? 0,
    adListenerCount: (e) => adListeners.get(e)?.size ?? 0,
  };
}

async function runTests(): Promise<void> {
  console.log('\n================================================================');
  console.log(' P0 FIX 09 REGRESSION SUITE: PLAYGAMA BRIDGE v2 INTEGRATION     ');
  console.log('================================================================\n');

  // --- TEST C: SDK Unavailable Fallback ---
  console.log('--- TEST C: Standalone Fallback (SDK Unavailable) ---');
  __resetPlaygamaForTests();
  __configurePlaygamaForTests({ runtime: () => null });
  const unavailStatus = await initializePlaygamaBridge();
  assert(unavailStatus === 'unavailable', 'TEST C: Unavailable SDK returns unavailable status');
  assert(getPlaygamaBridgeStatus() === 'unavailable', 'TEST C: Status getter reflects unavailable');
  assert(isPlatformAudioEnabled() === true, 'TEST C: Audio defaults to enabled in standalone mode');
  assert(isGamePaused() === false, 'TEST C: Game defaults to unpaused in standalone mode');
  assert((await notifyGameReady()) === false, 'TEST C: game_ready skipped safely when unavailable');
  const unavailPlayer = getPlatformPlayerCapabilities();
  assert(unavailPlayer.isAvailable === false && unavailPlayer.isGuest === true, 'TEST C: Player capabilities fallback safe');

  // --- TEST D: SDK Initialization Failure ---
  console.log('\n--- TEST D: SDK Initialization Failure ---');
  __resetPlaygamaForTests();
  const failMock = createMockBridge({ failInit: true });
  __configurePlaygamaForTests({ runtime: () => failMock.runtime });
  const failStatus = await initializePlaygamaBridge();
  assert(failStatus === 'failed', 'TEST D: Failed init returns failed without throwing');
  assert((await notifyGameReady()) === false, 'TEST D: game_ready not sent after init failure');
  const failAd = await showInterstitialSafely();
  assert(failAd.shown === false && failAd.state === 'skipped', 'TEST D: Ad wrapper skips after init failure');

  // --- TESTS A, B, E: Single-Flight Init & Single game_ready ---
  console.log('\n--- TESTS A/B/E: Init Once, Dedup & game_ready Once ---');
  __resetPlaygamaForTests();
  const mock = createMockBridge({ audioEnabled: false, paused: false });
  __configurePlaygamaForTests({ runtime: () => mock.runtime });
  const [s1, s2] = await Promise.all([initializePlaygamaBridge(), initializePlaygamaBridge()]);
  const s3 = await initializePlaygamaBridge();
  assert(s1 === 'initialized' && s2 === 'initialized' && s3 === 'initialized', 'TEST A/B: Concurrent & repeat init resolve initialized');
  assert(mock.initCalls() === 1, 'TEST B: Underlying bridge.initialize() called strictly once');

  reportLoadingProgress(140);
  assert(mock.progressUpdates[0] === 100, 'Loading progress clamped to 100');

  const r1 = await notifyGameReady();
  const r2 = await notifyGameReady();
  assert(r1 === true && r2 === false, 'TEST E: game_ready sent strictly once');
  assert(
    mock.messages.length === 1 && mock.messages[0] === PLATFORM_MESSAGE.GAME_READY,
    'TEST E: Official PLATFORM_MESSAGE.GAME_READY ("game_ready") emitted'
  );

  // --- TESTS F, G, H, I: Pause, Resume, Audio & Cleanup ---
  console.log('\n--- TESTS F/G/H/I: Pause, Resume, Audio & Cleanup ---');
  assert(isPlatformAudioEnabled() === false, 'TEST I: Reads initial platform isAudioEnabled=false');
  const pauseEvents: boolean[] = [];
  const audioEvents: boolean[] = [];
  const unsubPause = subscribePauseState((v) => pauseEvents.push(v));
  const unsubAudio = subscribeAudioState((v) => audioEvents.push(v));

  mock.emitPlatform(EVENT_NAME.PAUSE_STATE_CHANGED, true);
  mock.emitPlatform(EVENT_NAME.PAUSE_STATE_CHANGED, true); // duplicate ignored
  mock.emitPlatform(EVENT_NAME.PAUSE_STATE_CHANGED, false);
  mock.emitPlatform(EVENT_NAME.PAUSE_STATE_CHANGED, false); // duplicate ignored
  assert(
    pauseEvents.length === 2 && pauseEvents[0] === true && pauseEvents[1] === false,
    'TEST F/G: Pause & resume fire once each with duplicate suppression'
  );

  mock.emitPlatform(EVENT_NAME.AUDIO_STATE_CHANGED, true);
  mock.emitPlatform(EVENT_NAME.AUDIO_STATE_CHANGED, true); // duplicate ignored
  assert(
    audioEvents.length === 1 && audioEvents[0] === true && isPlatformAudioEnabled() === true,
    'TEST I: AUDIO_STATE_CHANGED deduplicated and updates state'
  );

  unsubPause();
  unsubAudio();
  cleanupPlaygamaBridge();
  assert(
    mock.platformListenerCount(EVENT_NAME.PAUSE_STATE_CHANGED) === 0 &&
      mock.platformListenerCount(EVENT_NAME.AUDIO_STATE_CHANGED) === 0,
    'TEST H: Cleanup detaches platform event listeners cleanly'
  );

  // --- TEST J: Ad Wrapper Preparation & Failure / Reward Rules ---
  console.log('\n--- TEST J: Ad Wrapper Disabled Default, Failure & Reward Rules ---');
  const capsDefault = getAdCapabilities();
  assert(capsDefault.liveAdsEnabled === false, 'TEST J: Live ads disabled by default');
  const skippedDefault = await showInterstitialSafely();
  assert(skippedDefault.reason === 'LIVE_ADS_DISABLED', 'TEST J: Interstitial skipped when live ads disabled');

  // Enable live ads in isolated mock test ONLY to verify state machine safety
  __resetPlaygamaForTests();
  const adMock = createMockBridge({
    onShowInterstitial: () => {
      setTimeout(() => adMock.emitAd(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, INTERSTITIAL_STATE.OPENED), 5);
      setTimeout(() => adMock.emitAd(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, INTERSTITIAL_STATE.FAILED), 10);
    },
    onShowRewarded: () => {
      setTimeout(() => adMock.emitAd(EVENT_NAME.REWARDED_STATE_CHANGED, REWARDED_STATE.OPENED), 5);
      setTimeout(() => adMock.emitAd(EVENT_NAME.REWARDED_STATE_CHANGED, REWARDED_STATE.CLOSED), 10);
    },
  });
  __configurePlaygamaForTests({ runtime: () => adMock.runtime, liveAdsEnabled: true });
  await initializePlaygamaBridge();

  const interP1 = showInterstitialSafely();
  const interDup = await showInterstitialSafely();
  const interRes = await interP1;
  assert(interDup.reason === 'AD_IN_FLIGHT', 'TEST J: Duplicate concurrent ad request blocked');
  assert(interRes.shown === false && interRes.state === INTERSTITIAL_STATE.FAILED, 'TEST J: Failed interstitial handled safely');
  assert(adMock.adListenerCount(EVENT_NAME.INTERSTITIAL_STATE_CHANGED) === 0, 'TEST J: Interstitial listener cleaned up');

  const rewardNoGrant = await showRewardedSafely();
  assert(rewardNoGrant.rewarded === false, 'TEST J: Closing rewarded ad without REWARDED state never grants reward');

  // Verify rewarded happy path grants ONLY when REWARDED state fires before CLOSED
  __resetPlaygamaForTests();
  const rewardOkMock = createMockBridge({
    onShowRewarded: () => {
      setTimeout(() => rewardOkMock.emitAd(EVENT_NAME.REWARDED_STATE_CHANGED, REWARDED_STATE.OPENED), 5);
      setTimeout(() => rewardOkMock.emitAd(EVENT_NAME.REWARDED_STATE_CHANGED, REWARDED_STATE.REWARDED), 8);
      setTimeout(() => rewardOkMock.emitAd(EVENT_NAME.REWARDED_STATE_CHANGED, REWARDED_STATE.CLOSED), 12);
    },
  });
  __configurePlaygamaForTests({ runtime: () => rewardOkMock.runtime, liveAdsEnabled: true });
  await initializePlaygamaBridge();
  const rewardGranted = await showRewardedSafely();
  assert(rewardGranted.shown === true && rewardGranted.rewarded === true, 'TEST J: Reward granted only after REWARDED state');
  assert(rewardOkMock.adListenerCount(EVENT_NAME.REWARDED_STATE_CHANGED) === 0, 'TEST J: Rewarded listener cleaned up');

  // --- TEST K: Player Identity Isolation ---
  console.log('\n--- TEST K: Room Auth & Platform Identity Isolation ---');
  const playerCaps = getPlatformPlayerCapabilities();
  assert(playerCaps.isAvailable === true && !('sessionToken' in playerCaps), 'TEST K: Platform player snapshot never exposes session tokens');

  // --- TEST L: Existing Classic & Duel Server Gameplay Unaffected ---
  console.log('\n--- TEST L: Classic & Duel Mode Sanity ---');
  const cHost = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'PG_CLASSIC',
    avatarId: 'falcon',
    gameMode: 'classic',
  })) as ApiResponse<RoomSessionResult>;
  const dHost = (await RoomManager.handleRequest({
    action: 'CREATE_ROOM',
    displayName: 'PG_DUEL',
    avatarId: 'ghost',
    gameMode: 'duel',
  })) as ApiResponse<RoomSessionResult>;
  assert(cHost.success === true && dHost.success === true, 'TEST L: Classic & Duel rooms create normally alongside Bridge module');
  await RoomStorage.deleteRoom(cHost.data!.room.roomCode);
  await RoomStorage.deleteRoom(dHost.data!.room.roomCode);

  __resetPlaygamaForTests();

  console.log('\n================================================================');
  console.log(` P0 FIX 09 REGRESSION SUMMARY: ${passed}/${passed + failed} TESTS PASSED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal P0 Fix 09 test error:', err);
  process.exit(1);
});
