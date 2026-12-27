import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Subtitles,
  RotateCcw,
} from 'lucide-react';
import chapters from '../../config/videoChapters.json';
import { DEFAULT_RELEASE_MANIFEST } from '../../config/release';
import { Badge } from '../ui/Badge';
import { triggerHaptic } from '../../services/haptics';

interface HindiVideoPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialChapterId?: string;
}

const RESUME_KEY = 'secret_agent_masterclass_resume_sec';
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/**
 * Responsive In-Game Hindi Masterclass Video Player.
 * Features: play/pause, fullscreen, volume, Hindi captions (WebVTT),
 * playback speed, resume watching (localStorage), and chapter navigation.
 */
export const HindiVideoPlayerModal: React.FC<HindiVideoPlayerModalProps> = ({
  isOpen,
  onClose,
  initialChapterId,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeChapter, setActiveChapter] = useState(chapters[0]?.id ?? 'intro');
  const [resumePromptSec, setResumePromptSec] = useState<number | null>(null);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setVideoError(false);
    try {
      const saved = parseFloat(localStorage.getItem(RESUME_KEY) || '0');
      if (Number.isFinite(saved) && saved > 10 && !initialChapterId) {
        setResumePromptSec(saved);
      } else {
        setResumePromptSec(null);
      }
    } catch {
      setResumePromptSec(null);
    }

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [isOpen, onClose, initialChapterId]);

  useEffect(() => {
    if (!isOpen || !initialChapterId || !videoRef.current) return;
    const ch = chapters.find((c) => c.id === initialChapterId);
    if (ch) {
      videoRef.current.currentTime = ch.start;
      setActiveChapter(ch.id);
    }
  }, [isOpen, initialChapterId]);

  useEffect(() => {
    if (!videoRef.current) return;
    const tracks = videoRef.current.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = captionsOn ? 'showing' : 'hidden';
    }
  }, [captionsOn, isOpen]);

  if (!isOpen) return null;

  const jumpTo = (sec: number, chapterId?: string) => {
    triggerHaptic('tap');
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = sec;
    if (chapterId) setActiveChapter(chapterId);
    setResumePromptSec(null);
    void v.play().catch(() => undefined);
  };

  const togglePlay = () => {
    triggerHaptic('tap');
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  };

  const toggleMute = () => {
    triggerHaptic('tap');
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  };

  const cycleSpeed = () => {
    triggerHaptic('tap');
    const idx = SPEEDS.indexOf(speed);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const requestFullscreen = () => {
    triggerHaptic('tap');
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => undefined);
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    setCurrentTime(t);
    if (t > 5 && t < (v.duration || 9999) - 5) {
      try {
        localStorage.setItem(RESUME_KEY, String(Math.floor(t)));
      } catch {
        // ignore storage errors
      }
    }
    // Highlight current chapter
    let current = chapters[0]?.id ?? 'intro';
    for (const ch of chapters) {
      if (t >= ch.start - 0.5) current = ch.id;
    }
    setActiveChapter(current);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hindi Gameplay Masterclass Video Player"
      className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        className="w-full sm:max-w-4xl max-h-[94dvh] overflow-y-auto bg-agency-card border border-agency-border rounded-t-2xl sm:rounded-2xl shadow-2xl p-4 sm:p-6 pb-safe space-y-4 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <Badge variant="classified" size="sm" withDot>
              HINDI MASTERCLASS // 1080p
            </Badge>
            <h3 className="text-lg sm:text-xl font-extrabold text-agency-text tracking-tight">
              Secret Agent — Complete Hindi Gameplay Guide
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="w-9 h-9 rounded-lg bg-agency-surface border border-agency-border flex items-center justify-center text-agency-muted hover:text-agency-text shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Resume Watching Bar */}
        {resumePromptSec !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-agency-accent/10 border border-agency-accent/30 text-xs">
            <span className="text-agency-text font-medium">
              Resume watching from <strong>{formatTime(resumePromptSec)}</strong>?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => jumpTo(resumePromptSec)}
                className="px-3 py-1 rounded-lg bg-agency-accent text-agency-accentText font-mono font-bold text-[11px]"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem(RESUME_KEY);
                  } catch {
                    // ignore
                  }
                  jumpTo(0, 'intro');
                }}
                className="px-2.5 py-1 rounded-lg bg-agency-surface text-agency-muted font-mono text-[11px] flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                START OVER
              </button>
            </div>
          </div>
        )}

        {/* Video Viewport */}
        <div className="relative rounded-xl overflow-hidden bg-[#11151B] border border-agency-border aspect-video">
          {videoError ? (
            <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 space-y-2 text-white">
              <p className="text-sm font-bold">Video temporarily unavailable offline.</p>
              <p className="text-xs text-slate-300">
                Reconnect to stream the Hindi Masterclass or try the offline 60s Practice Round.
              </p>
            </div>
          ) : (
            <video
              ref={videoRef}
              src={DEFAULT_RELEASE_MANIFEST.videoUrl}
              poster={DEFAULT_RELEASE_MANIFEST.thumbnailUrl}
              preload="metadata"
              playsInline
              onClick={togglePlay}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={handleTimeUpdate}
              onError={() => setVideoError(true)}
              className="w-full h-full object-contain cursor-pointer"
            >
              <track
                kind="subtitles"
                src={DEFAULT_RELEASE_MANIFEST.subtitlesUrl}
                srcLang="hi"
                label="हिन्दी Subtitles"
                default
              />
            </video>
          )}
        </div>

        {/* Custom Touch-Friendly Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-agency-bgSecondary border border-agency-border">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="h-9 px-3 rounded-lg bg-agency-accent text-agency-accentText font-mono text-xs font-bold flex items-center gap-1.5"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
            </button>
            <span className="font-mono text-xs text-agency-muted">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cycleSpeed}
              aria-label="Playback speed"
              className="h-9 px-2.5 rounded-lg bg-agency-card border border-agency-border font-mono text-xs font-bold text-agency-text hover:border-agency-accent"
            >
              {speed}×
            </button>
            <button
              type="button"
              onClick={() => setCaptionsOn((v) => !v)}
              aria-label={captionsOn ? 'Disable subtitles' : 'Enable subtitles'}
              className={`h-9 px-2.5 rounded-lg border flex items-center gap-1 font-mono text-xs font-bold ${
                captionsOn
                  ? 'bg-agency-accent/15 border-agency-accent text-agency-accent'
                  : 'bg-agency-card border-agency-border text-agency-muted'
              }`}
            >
              <Subtitles className="w-4 h-4" />
              <span className="hidden sm:inline">CC</span>
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              className="h-9 w-9 rounded-lg bg-agency-card border border-agency-border flex items-center justify-center text-agency-text"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-agency-danger" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={requestFullscreen}
              aria-label="Toggle fullscreen"
              className="h-9 w-9 rounded-lg bg-agency-card border border-agency-border flex items-center justify-center text-agency-text"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Chapter Jump Strip */}
        <div className="space-y-2">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-agency-muted">
            Jump to Chapter
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {chapters.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => jumpTo(ch.start, ch.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-mono font-semibold shrink-0 border transition-colors touch-manipulation ${
                  activeChapter === ch.id
                    ? 'bg-agency-accent text-agency-accentText border-agency-accent'
                    : 'bg-agency-card text-agency-text border-agency-border hover:border-agency-accent/50'
                }`}
              >
                {ch.label} · {formatTime(ch.start)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
