import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Music, Sparkles } from 'lucide-react';
import { audioEngine, type AudioPreferences } from '../../services/audioEngine';

export const AudioControl: React.FC = () => {
  const [prefs, setPrefs] = useState<AudioPreferences>(() => audioEngine.getPreferences());
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return audioEngine.subscribe(setPrefs);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          audioEngine.unlock();
          setOpen((v) => !v);
        }}
        className={`flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-agency-accent shrink-0 ${
          prefs.muted
            ? 'bg-agency-surface/60 border-agency-border text-agency-muted hover:text-white'
            : 'bg-agency-surface border-agency-accent/40 text-agency-accent hover:bg-agency-accent/10'
        }`}
        aria-label={prefs.muted ? 'Audio muted — open audio settings' : 'Open audio settings'}
        aria-expanded={open}
        title="Audio Controls"
      >
        {prefs.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Audio Settings"
          className="absolute right-0 mt-2 w-64 rounded-xl bg-agency-card border border-agency-border shadow-2xl p-4 space-y-4 z-50 animate-in zoom-in-95"
        >
          <div className="flex items-center justify-between border-b border-agency-border/60 pb-2">
            <span className="text-[11px] font-mono font-bold tracking-wider text-white uppercase">
              AUDIO // SOUND
            </span>
            <button
              type="button"
              onClick={() => audioEngine.toggleMute()}
              className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold border transition-colors ${
                prefs.muted
                  ? 'bg-agency-warning/15 text-agency-warning border-agency-warning/40'
                  : 'bg-agency-accent/15 text-agency-accent border-agency-accent/40'
              }`}
            >
              {prefs.muted ? 'MUTED' : 'ON'}
            </button>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-agency-muted">
              <span className="flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-agency-accent" />
                MUSIC
              </span>
              <span className="text-white">{Math.round(prefs.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(prefs.musicVolume * 100)}
              onChange={(e) => {
                audioEngine.unlock();
                audioEngine.setMusicVolume(Number(e.target.value) / 100);
              }}
              className="w-full accent-[#00FF88] cursor-pointer"
              aria-label="Background music volume"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-agency-muted">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-agency-accent" />
                SFX
              </span>
              <span className="text-white">{Math.round(prefs.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(prefs.sfxVolume * 100)}
              onChange={(e) => {
                audioEngine.unlock();
                audioEngine.setSfxVolume(Number(e.target.value) / 100);
              }}
              onPointerUp={() => audioEngine.playSfx('select')}
              className="w-full accent-[#00FF88] cursor-pointer"
              aria-label="Sound effects volume"
            />
          </label>
        </div>
      )}
    </div>
  );
};
