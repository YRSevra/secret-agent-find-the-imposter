/**
 * Central Release & Version Configuration (Single Source of Truth for UI & Update Checks)
 *
 * Future releases can be updated in one step using:
 *   node scripts/bump-release.mjs <version> "<short release note>"
 *
 * Never put secrets, tokens, or signing keys in this file.
 */

export interface AndroidApkMetadata {
  available: boolean;
  url: string | null;
  version: string | null;
  sizeLabel: string | null;
  minAndroid: string;
  sha256: string | null;
  packageId: string;
}

export interface ReleaseManifest {
  currentVersion: string;
  latestVersion: string;
  minimumSupportedVersion: string;
  releaseDate: string;
  mandatoryUpdate: boolean;
  updateMessage: string;
  releaseNotes: string[];
  updateUrl: string;
  videoUrl: string;
  subtitlesUrl: string;
  thumbnailUrl: string;
  androidApk: AndroidApkMetadata;
}

export const APP_VERSION = '0.5.0';

export const DEFAULT_RELEASE_MANIFEST: ReleaseManifest = {
  currentVersion: APP_VERSION,
  latestVersion: APP_VERSION,
  minimumSupportedVersion: '0.4.0',
  releaseDate: '2026-12-27',
  mandatoryUpdate: false,
  updateMessage:
    'Fresh ivory spy redesign, chaptered Hindi Masterclass video, smart auto-updates, and smoother mobile gameplay!',
  releaseNotes: [
    'Premium warm-ivory light theme with optional dark mode toggle',
    'Smart in-app PWA update notifications (never interrupts active matches)',
    '5+ minute Hindi Gameplay Masterclass with chapters & captions',
    'Improved mobile bottom sheets, clue guides, and Practice Round',
  ],
  updateUrl: 'https://secret-agent-find-the-imposter.netlify.app/',
  videoUrl: './videos/secret-agent-hindi-masterclass.mp4',
  subtitlesUrl: './videos/subtitles-hi.vtt',
  thumbnailUrl: './tutorial/masterclass-thumbnail.jpg',
  androidApk: {
    available: false,
    url: null,
    version: null,
    sizeLabel: null,
    minAndroid: 'Android 8.0+',
    sha256: null,
    packageId: 'com.yrsevra.secretagent',
  },
};

/**
 * Validates that an external download or update URL uses HTTPS or safe relative paths.
 */
export function isSafeReleaseUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('./') || url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Compares two semver strings (`a` vs `b`):
 *   -1 if a < b
 *    0 if a === b
 *    1 if a > b
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const clean = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => {
        const parsed = parseInt(n, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      });
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da < db) return -1;
    if (da > db) return 1;
  }
  return 0;
}
