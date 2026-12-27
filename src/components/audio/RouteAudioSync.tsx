import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { audioEngine, type MusicState } from '../../services/audioEngine';

function getMusicStateForPath(pathname: string): MusicState {
  if (pathname.endsWith('/voting')) return 'voting';
  if (pathname.endsWith('/round-summary') || pathname.endsWith('/final-results')) return 'results';
  if (
    pathname.endsWith('/role-reveal') ||
    pathname.endsWith('/discussion') ||
    pathname.endsWith('/duel-guess') ||
    pathname === '/practice'
  ) {
    return 'gameplay';
  }
  if (pathname.startsWith('/room/')) return 'lobby';
  return 'home';
}

/**
 * Unlocks Web Audio on the first user gesture and smoothly switches the single
 * active procedural background music track based on the current game route.
 */
export const RouteAudioSync: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const unlockOnce = () => {
      audioEngine.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    audioEngine.setMusicState(getMusicStateForPath(pathname));
  }, [pathname]);

  return null;
};
