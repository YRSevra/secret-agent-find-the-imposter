import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { AudioControl } from '../audio/AudioControl';
import { ThemeToggle } from '../ui/ThemeToggle';
import { GameHelpSheet, type GamePhaseKey } from './GameHelpSheet';
import { triggerHaptic } from '../../services/haptics';

function detectPhase(pathname: string): { key: GamePhaseKey; label: string } {
  if (pathname.endsWith('/role-reveal')) return { key: 'role-reveal', label: 'ROLE' };
  if (pathname.endsWith('/discussion')) return { key: 'discussion', label: 'DISCUSS' };
  if (pathname.endsWith('/voting')) return { key: 'voting', label: 'VOTE' };
  if (pathname.endsWith('/duel-guess')) return { key: 'duel-guess', label: 'DUEL' };
  if (pathname.endsWith('/round-summary')) return { key: 'round-summary', label: 'RESULT' };
  if (pathname.endsWith('/final-results')) return { key: 'final-results', label: 'FINAL' };
  if (pathname.endsWith('/rematch')) return { key: 'rematch', label: 'REMATCH' };
  return { key: 'lobby', label: 'LOBBY' };
}

function extractRoomCode(pathname: string): string | null {
  const m = pathname.match(/^\/room\/([A-Za-z0-9]{4,8})/);
  return m ? m[1].toUpperCase() : null;
}

/**
 * Compact mobile-first in-game app bar shown on all `/room/:code/*` routes.
 * Replaces the full desktop website Navbar & Footer so installed Android PWA
 * gameplay feels like a real dedicated mobile game.
 */
export const GameTopBar: React.FC = () => {
  const { pathname } = useLocation();
  const [helpOpen, setHelpOpen] = useState(false);

  const phase = detectPhase(pathname);
  const roomCode = extractRoomCode(pathname);

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-agency-bg/92 backdrop-blur-md border-b border-agency-border/80 pt-safe px-safe">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          {/* Left: compact game emblem + phase + room code */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-agency-surface border border-agency-accent/40 flex items-center justify-center shrink-0">
              <img
                src={`${import.meta.env.BASE_URL}logo.svg`}
                alt="Secret Agent"
                className="w-5 h-5"
              />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-2 py-0.5 rounded bg-agency-accent/15 border border-agency-accent/40 text-agency-accent font-mono text-[10px] font-extrabold tracking-wider shrink-0">
                {phase.label}
              </span>
              {roomCode && (
                <span className="font-mono text-xs font-bold text-white tracking-widest truncate">
                  {roomCode}
                </span>
              )}
            </div>
          </div>

          {/* Right: touch-friendly contextual HELP button + AudioControl */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setHelpOpen(true);
              }}
              aria-label="Open in-game Hindi help"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg bg-agency-surface border border-agency-accent/40 text-agency-accent hover:bg-agency-accent/10 font-mono text-[11px] font-bold tracking-wider transition-colors touch-manipulation"
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>HELP</span>
            </button>
            <ThemeToggle />
            <AudioControl />
          </div>
        </div>
      </header>

      <GameHelpSheet isOpen={helpOpen} onClose={() => setHelpOpen(false)} phase={phase.key} />
    </>
  );
};
