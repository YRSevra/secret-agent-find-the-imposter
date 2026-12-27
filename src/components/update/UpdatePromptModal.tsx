import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { updateManager, type UpdateState } from '../../services/updateManager';
import { APP_VERSION } from '../../config/release';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

/**
 * Smart PWA Update Dialog.
 * - Shows automatically when a newer version or waiting service worker is detected.
 * - Defers optional updates during active multiplayer matches so games are never disrupted.
 * - Enforces mandatory updates when `minimumSupportedVersion` exceeds the installed build.
 */
export const UpdatePromptModal: React.FC = () => {
  const [state, setState] = useState<UpdateState>(() => updateManager.getState());

  useEffect(() => {
    void updateManager.init();
    return updateManager.subscribe(setState);
  }, []);

  const shouldShow =
    state.updateAvailable &&
    (state.mandatory || !state.deferredForActiveMatch) &&
    state.status !== 'offline';

  if (!shouldShow) return null;

  const isUpdating = state.status === 'updating';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Update Available"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-agency-card border border-agency-border rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 pb-safe space-y-4 animate-sheet-up">
        <div className="w-10 h-1 rounded-full bg-agency-border mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <Badge variant={state.mandatory ? 'danger' : 'classified'} size="sm" withDot>
              {state.mandatory ? (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  <span>MANDATORY UPDATE</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" />
                  <span>NEW UPDATE READY</span>
                </>
              )}
            </Badge>
            <h3 className="text-lg font-extrabold text-agency-text tracking-tight">
              Secret Agent v{state.manifest.latestVersion}
            </h3>
            <p className="text-xs font-mono text-agency-muted">
              Installed: v{APP_VERSION} → New: v{state.manifest.latestVersion}
            </p>
          </div>
        </div>

        <p className="text-sm text-agency-muted leading-relaxed">
          {state.manifest.updateMessage}
        </p>

        {state.manifest.releaseNotes.length > 0 && (
          <div className="p-3.5 rounded-xl bg-agency-bgSecondary border border-agency-border space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-agency-accent">
              What&apos;s New
            </div>
            <ul className="space-y-1.5 text-xs text-agency-text">
              {state.manifest.releaseNotes.map((note) => (
                <li key={note} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-agency-accent shrink-0 mt-0.5" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {state.status === 'error' && state.errorMessage && (
          <div className="p-3 rounded-xl bg-agency-danger/10 border border-agency-danger/30 text-xs text-agency-danger flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{state.errorMessage}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <Button
            variant="primary"
            size="md"
            fullWidth
            isLoading={isUpdating}
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => void updateManager.applyUpdate()}
          >
            {state.status === 'error' ? 'RETRY UPDATE' : 'UPDATE NOW'}
          </Button>
          {!state.mandatory && !isUpdating && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => updateManager.dismissOptionalUpdate()}
            >
              LATER
            </Button>
          )}
        </div>

        <p className="text-[10px] font-mono text-agency-muted text-center">
          Your audio, theme, and player preferences are preserved automatically.
        </p>
      </div>
    </div>
  );
};
