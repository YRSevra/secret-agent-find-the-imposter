import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { getSavedTheme, toggleTheme, type ThemeMode } from '../../services/theme';
import { triggerHaptic } from '../../services/haptics';

export const ThemeToggle: React.FC = () => {
  const [mode, setMode] = useState<ThemeMode>(() => getSavedTheme());

  const handleToggle = () => {
    triggerHaptic('tap');
    setMode(toggleTheme());
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={mode === 'dark' ? 'Light theme' : 'Dark theme'}
      className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-agency-border bg-agency-card text-agency-muted hover:text-agency-text hover:border-agency-accent/50 transition-colors touch-manipulation shrink-0"
    >
      {mode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
