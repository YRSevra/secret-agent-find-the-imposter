/**
 * Theme Preference Service
 * - Primary default: 'light' (Warm Ivory Dossier editorial game brand)
 * - Optional toggle: 'dark' (Refined Midnight Spy)
 */

export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'secret_agent_theme';

export function getSavedTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    // ignore storage failures
  }
  return 'light';
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('theme-dark');
  } else {
    root.classList.remove('theme-dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#0D1117' : '#FBF8F3');
  }
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore storage failures
  }
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = getSavedTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}
