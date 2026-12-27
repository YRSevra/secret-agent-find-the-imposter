/**
 * Subtle Mobile Haptic Feedback Helper
 *
 * Uses `navigator.vibrate` safely when supported by the device/browser.
 * Respects `prefers-reduced-motion` and silently no-ops everywhere else.
 */

export type HapticPattern = 'tap' | 'select' | 'reveal' | 'confirm' | 'success' | 'warning';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 8,
  select: 14,
  reveal: [22, 40, 28],
  confirm: [16, 28, 16],
  success: [24, 40, 50],
  warning: [36, 32, 36],
};

function canVibrate(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (typeof navigator.vibrate !== 'function') return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
  } catch {
    // ignore matchMedia failures
  }
  return true;
}

export function triggerHaptic(pattern: HapticPattern): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Blocked or unsupported on this device
  }
}
