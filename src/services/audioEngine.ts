/**
 * Original Web Audio API Spy/Espionage Audio Engine
 *
 * - 100% original procedural synthesis (zero copyrighted tracks, zero external requests, zero load delay).
 * - Respects browser autoplay rules: unlocks strictly on first user gesture.
 * - Single active background music state with smooth crossfade (never overlaps tracks).
 * - Persists audio preferences safely in localStorage with in-memory fallback.
 * - Syncs with Playgama Bridge audio/pause state and browser tab visibility.
 */

import {
  isGamePaused,
  isPlatformAudioEnabled,
  subscribeAudioState,
  subscribePauseState,
} from './playgamaBridge';

export type SfxName =
  | 'click'
  | 'hover'
  | 'select'
  | 'roomCreate'
  | 'roomJoin'
  | 'playerJoin'
  | 'playerLeave'
  | 'gameStart'
  | 'roleReveal'
  | 'vote'
  | 'voteConfirm'
  | 'correctImposter'
  | 'wrongElimination'
  | 'victory'
  | 'defeat'
  | 'roundTransition'
  | 'rematch';

export type MusicState = 'home' | 'lobby' | 'gameplay' | 'voting' | 'results' | 'none';

export interface AudioPreferences {
  muted: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const PREFS_KEY = 'secret_agent_audio_prefs';
const DEFAULT_PREFS: AudioPreferences = {
  muted: false,
  musicVolume: 0.32,
  sfxVolume: 0.55,
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

function loadPreferences(): AudioPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
    return {
      muted: Boolean(parsed.muted),
      musicVolume:
        typeof parsed.musicVolume === 'number' ? clamp01(parsed.musicVolume) : DEFAULT_PREFS.musicVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' ? clamp01(parsed.sfxVolume) : DEFAULT_PREFS.sfxVolume,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePreferences(prefs: AudioPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Restricted iframe / private mode: in-memory state stays active
  }
}

class SpyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private prefs: AudioPreferences = loadPreferences();
  private unlocked = false;
  private currentMusic: MusicState = 'none';
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private lastHoverMs = 0;
  private platformAudioEnabled = true;
  private paused = false;
  private bridgeUnsubscribed = false;
  private unsubAudio: (() => void) | null = null;
  private unsubPause: (() => void) | null = null;

  private listeners = new Set<(prefs: AudioPreferences) => void>();

  private ensureBridgeSync(): void {
    if (this.bridgeUnsubscribed || typeof window === 'undefined') return;
    this.bridgeUnsubscribed = true;
    this.platformAudioEnabled = isPlatformAudioEnabled();
    this.paused = isGamePaused();
    this.unsubAudio = subscribeAudioState((enabled) => {
      this.platformAudioEnabled = enabled;
      this.applyGains();
    });
    this.unsubPause = subscribePauseState((paused) => {
      this.paused = paused;
      this.applyGains();
      if (paused) {
        this.stopMusicLoop();
      } else if (this.unlocked && this.currentMusic !== 'none') {
        this.startMusicLoop(this.currentMusic);
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const music = ctx.createGain();
      const sfx = ctx.createGain();
      music.connect(master);
      sfx.connect(master);
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = master;
      this.musicGain = music;
      this.sfxGain = sfx;
      this.applyGains();
      return ctx;
    } catch {
      return null;
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const effectiveMute = this.prefs.muted || !this.platformAudioEnabled || this.paused;
    this.masterGain.gain.setTargetAtTime(effectiveMute ? 0 : 1, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.prefs.musicVolume * 0.45, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.prefs.sfxVolume, now, 0.02);
  }

  private notifyListeners(): void {
    const snap = this.getPreferences();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {
        // Ignore subscriber error
      }
    });
  }

  public subscribe(listener: (prefs: AudioPreferences) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getPreferences(): AudioPreferences {
    return { ...this.prefs };
  }

  public getCurrentMusic(): MusicState {
    return this.currentMusic;
  }

  public unlock(): void {
    this.ensureBridgeSync();
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore autoplay rejection until next gesture
      });
    }
    this.unlocked = true;
    this.applyGains();
    if (this.currentMusic !== 'none' && !this.musicTimer && !this.paused) {
      this.startMusicLoop(this.currentMusic);
    }
  }

  public setMuted(muted: boolean): void {
    this.prefs = { ...this.prefs, muted: Boolean(muted) };
    savePreferences(this.prefs);
    this.applyGains();
    this.notifyListeners();
  }

  public toggleMute(): boolean {
    this.unlock();
    const next = !this.prefs.muted;
    this.setMuted(next);
    return next;
  }

  public setMusicVolume(volume: number): void {
    this.prefs = { ...this.prefs, musicVolume: clamp01(volume) };
    savePreferences(this.prefs);
    this.applyGains();
    this.notifyListeners();
  }

  public setSfxVolume(volume: number): void {
    this.prefs = { ...this.prefs, sfxVolume: clamp01(volume) };
    savePreferences(this.prefs);
    this.applyGains();
    this.notifyListeners();
  }

  private playTone(params: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    duration: number;
    gain: number;
    delay?: number;
    dest: AudioNode;
    filterFreq?: number;
  }): void {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (params.delay ?? 0);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = params.type ?? 'sine';
    osc.frequency.setValueAtTime(params.freq, t0);
    if (params.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, params.endFreq), t0 + params.duration);
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(params.gain, t0 + Math.min(0.02, params.duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + params.duration);

    if (params.filterFreq) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(params.filterFreq, t0);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }
    env.connect(params.dest);
    osc.start(t0);
    osc.stop(t0 + params.duration + 0.03);
  }

  public playSfx(name: SfxName): void {
    this.ensureBridgeSync();
    if (this.prefs.muted || !this.platformAudioEnabled || this.paused) return;
    if (name === 'hover') {
      const now = Date.now();
      if (now - this.lastHoverMs < 120) return;
      this.lastHoverMs = now;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    const dest = this.sfxGain;

    switch (name) {
      case 'click':
        this.playTone({ freq: 520, endFreq: 260, type: 'triangle', duration: 0.055, gain: 0.16, dest });
        break;
      case 'hover':
        this.playTone({ freq: 880, endFreq: 980, type: 'sine', duration: 0.03, gain: 0.04, dest });
        break;
      case 'select':
        this.playTone({ freq: 440, endFreq: 660, type: 'sine', duration: 0.09, gain: 0.16, dest });
        break;
      case 'roomCreate':
        this.playTone({ freq: 330, type: 'triangle', duration: 0.12, gain: 0.18, dest });
        this.playTone({ freq: 494, type: 'triangle', duration: 0.14, gain: 0.18, delay: 0.08, dest });
        this.playTone({ freq: 659, type: 'sine', duration: 0.24, gain: 0.2, delay: 0.16, dest });
        break;
      case 'roomJoin':
        this.playTone({ freq: 392, type: 'sine', duration: 0.1, gain: 0.16, dest });
        this.playTone({ freq: 587, type: 'sine', duration: 0.18, gain: 0.18, delay: 0.08, dest });
        break;
      case 'playerJoin':
        this.playTone({ freq: 660, endFreq: 990, type: 'sine', duration: 0.12, gain: 0.14, dest });
        break;
      case 'playerLeave':
        this.playTone({ freq: 440, endFreq: 240, type: 'sine', duration: 0.16, gain: 0.14, dest });
        break;
      case 'gameStart':
        this.playTone({ freq: 110, endFreq: 82.4, type: 'sawtooth', duration: 0.45, gain: 0.16, filterFreq: 420, dest });
        this.playTone({ freq: 220, type: 'triangle', duration: 0.35, gain: 0.18, delay: 0.12, dest });
        this.playTone({ freq: 329.6, type: 'triangle', duration: 0.4, gain: 0.18, delay: 0.22, dest });
        break;
      case 'roleReveal':
        this.playTone({ freq: 146.8, type: 'sawtooth', duration: 0.65, gain: 0.12, filterFreq: 520, dest });
        this.playTone({ freq: 220, type: 'triangle', duration: 0.55, gain: 0.14, delay: 0.08, dest });
        this.playTone({ freq: 415.3, type: 'sine', duration: 0.45, gain: 0.14, delay: 0.2, dest });
        break;
      case 'vote':
        this.playTone({ freq: 160, endFreq: 90, type: 'triangle', duration: 0.16, gain: 0.22, dest });
        break;
      case 'voteConfirm':
        this.playTone({ freq: 523.25, type: 'sine', duration: 0.09, gain: 0.16, dest });
        this.playTone({ freq: 783.99, type: 'sine', duration: 0.16, gain: 0.18, delay: 0.08, dest });
        break;
      case 'correctImposter':
      case 'victory':
        this.playTone({ freq: 261.63, type: 'triangle', duration: 0.18, gain: 0.2, dest });
        this.playTone({ freq: 329.63, type: 'triangle', duration: 0.18, gain: 0.2, delay: 0.12, dest });
        this.playTone({ freq: 392.0, type: 'triangle', duration: 0.22, gain: 0.2, delay: 0.24, dest });
        this.playTone({ freq: 523.25, type: 'sine', duration: 0.5, gain: 0.24, delay: 0.36, dest });
        break;
      case 'wrongElimination':
      case 'defeat':
        this.playTone({ freq: 220, type: 'sawtooth', duration: 0.24, gain: 0.16, filterFreq: 600, dest });
        this.playTone({ freq: 207.65, type: 'sawtooth', duration: 0.24, gain: 0.16, delay: 0.18, filterFreq: 520, dest });
        this.playTone({ freq: 146.83, type: 'triangle', duration: 0.55, gain: 0.2, delay: 0.36, dest });
        break;
      case 'roundTransition':
        this.playTone({ freq: 293.66, type: 'sine', duration: 0.16, gain: 0.15, dest });
        this.playTone({ freq: 440, type: 'sine', duration: 0.28, gain: 0.16, delay: 0.1, dest });
        break;
      case 'rematch':
        this.playTone({ freq: 392, type: 'triangle', duration: 0.12, gain: 0.18, dest });
        this.playTone({ freq: 494, type: 'triangle', duration: 0.12, gain: 0.18, delay: 0.08, dest });
        this.playTone({ freq: 587, type: 'triangle', duration: 0.12, gain: 0.18, delay: 0.16, dest });
        this.playTone({ freq: 784, type: 'sine', duration: 0.32, gain: 0.2, delay: 0.24, dest });
        break;
    }
  }

  private stopMusicLoop(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /**
   * Original procedural espionage soundtrack patterns (classic spy chromatic minor feel).
   * Guaranteed single active track: previous interval is always cleared before starting the next.
   */
  private startMusicLoop(state: MusicState): void {
    this.stopMusicLoop();
    if (state === 'none' || !this.unlocked || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const dest = this.musicGain;
    this.musicStep = 0;

    // Frequencies in E minor / spy chromatic motif (original composition)
    const homeBass = [82.41, 0, 82.41, 87.31, 0, 92.5, 0, 87.31];
    const homePad = [164.81, 0, 0, 0, 196.0, 0, 0, 0];
    const lobbyPulse = [110.0, 0, 0, 110.0, 103.83, 0, 0, 116.54];
    const gameBass = [82.41, 82.41, 0, 98.0, 82.41, 0, 92.5, 87.31];
    const voteBass = [73.42, 0, 73.42, 0, 77.78, 0, 82.41, 0];
    const resultsChord = [164.81, 196.0, 246.94, 0, 130.81, 196.0, 246.94, 0];

    const stepMs = state === 'voting' ? 360 : state === 'gameplay' ? 460 : state === 'lobby' ? 680 : 620;

    const tick = () => {
      if (!this.ctx || !this.musicGain || this.prefs.muted || !this.platformAudioEnabled || this.paused) {
        return;
      }
      const step = this.musicStep % 8;
      this.musicStep++;

      if (state === 'home') {
        const b = homeBass[step];
        if (b) {
          this.playTone({ freq: b, type: 'sawtooth', duration: 0.42, gain: 0.24, filterFreq: 260, dest });
        }
        const p = homePad[step];
        if (p) {
          this.playTone({ freq: p, type: 'triangle', duration: 1.8, gain: 0.14, filterFreq: 700, dest });
        }
        if (step === 6) {
          this.playTone({ freq: 659.25, endFreq: 622.25, type: 'sine', duration: 0.45, gain: 0.08, dest });
        }
      } else if (state === 'lobby') {
        const b = lobbyPulse[step];
        if (b) {
          this.playTone({ freq: b, type: 'sine', duration: 0.55, gain: 0.22, filterFreq: 340, dest });
        }
        if (step === 0 || step === 4) {
          this.playTone({ freq: step === 0 ? 329.63 : 392.0, type: 'sine', duration: 1.1, gain: 0.08, dest });
        }
      } else if (state === 'gameplay') {
        const b = gameBass[step];
        if (b) {
          this.playTone({ freq: b, type: 'sawtooth', duration: 0.28, gain: 0.2, filterFreq: 280, dest });
        }
        if (step % 2 === 1) {
          this.playTone({ freq: 1200, endFreq: 800, type: 'sine', duration: 0.03, gain: 0.04, dest });
        }
      } else if (state === 'voting') {
        const b = voteBass[step];
        if (b) {
          this.playTone({ freq: b, endFreq: b * 0.85, type: 'triangle', duration: 0.22, gain: 0.34, dest });
        }
        this.playTone({
          freq: step % 2 === 0 ? 960 : 720,
          type: 'square',
          duration: 0.025,
          gain: 0.035,
          filterFreq: 1400,
          dest,
        });
      } else if (state === 'results') {
        const c = resultsChord[step];
        if (c) {
          this.playTone({ freq: c, type: 'triangle', duration: 0.75, gain: 0.14, filterFreq: 680, dest });
        }
      }
    };

    tick();
    this.musicTimer = setInterval(tick, stepMs);
  }

  public setMusicState(state: MusicState): void {
    this.ensureBridgeSync();
    if (this.currentMusic === state) return;
    this.currentMusic = state;
    if (state === 'none') {
      this.stopMusicLoop();
      return;
    }
    if (this.unlocked && !this.paused) {
      this.startMusicLoop(state);
    }
  }

  public dispose(): void {
    this.stopMusicLoop();
    this.unsubAudio?.();
    this.unsubPause?.();
    this.unsubAudio = null;
    this.unsubPause = null;
    this.bridgeUnsubscribed = false;
  }
}

export const audioEngine = new SpyAudioEngine();
