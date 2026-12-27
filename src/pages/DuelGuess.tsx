import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DuelGuessView, Player, Room } from '../types/game';
import { GameApiService } from '../services/gameApi';
import { triggerHaptic } from '../services/haptics';
import { getAvatarById } from '../constants/avatars';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Lock,
  Radio,
  Shield,
  ShieldAlert,
  Swords,
  Target,
  Wifi,
  WifiOff,
} from 'lucide-react';

export const DuelGuess: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [duelGuess, setDuelGuess] = useState<DuelGuessView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [networkStatus, setNetworkStatus] = useState<'connected' | 'reconnecting' | 'error'>('connected');
  const [actionError, setActionError] = useState<string | null>(null);

  const [guessInput, setGuessInput] = useState('');
  const [confirmMode, setConfirmMode] = useState<'guess' | 'abstain' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isApplyingScores, setIsApplyingScores] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(45);

  const isMountedRef = useRef(true);
  const isPollingRef = useRef(false);
  const lastDuelIdRef = useRef<string | null>(null);
  const lastDuelVersionRef = useRef(-1);
  const lastDuelStatusRef = useRef<DuelGuessView['status'] | null>(null);
  const consecutiveFailuresRef = useRef(0);
  const isNetworkErrorRef = useRef(false);
  const triggeredExpiryIdRef = useRef<string | null>(null);

  const applyDuelState = useCallback((next: DuelGuessView) => {
    const isNewSession = next.duelGuessId !== lastDuelIdRef.current;
    const isNewer =
      next.version > lastDuelVersionRef.current || next.status !== lastDuelStatusRef.current;

    if (!isNewSession && !isNewer) return;

    if (isNewSession && lastDuelIdRef.current !== null) {
      setGuessInput('');
      setConfirmMode(null);
    }

    lastDuelIdRef.current = next.duelGuessId;
    lastDuelVersionRef.current = next.version;
    lastDuelStatusRef.current = next.status;
    setDuelGuess(next);
  }, []);

  const fetchDuelState = useCallback(async () => {
    if (!code || isPollingRef.current) return;
    isPollingRef.current = true;

    try {
      const roomRes = await GameApiService.getRoom(code);
      if (!isMountedRef.current) return;

      if (!roomRes.success || !roomRes.data) {
        consecutiveFailuresRef.current++;
        const isTerminal =
          roomRes.code === 'ROOM_NOT_FOUND' || roomRes.code === 'STORAGE_CONFIG_ERROR';
        if (isTerminal || consecutiveFailuresRef.current >= 3) {
          setNetworkStatus('error');
          isNetworkErrorRef.current = true;
          setActionError(roomRes.error || 'Unable to synchronize with duel terminal. Retrying...');
          setIsLoading(false);
        } else {
          setNetworkStatus('reconnecting');
        }
        return;
      }

      const latestRoom = roomRes.data.room;
      setRoom(latestRoom);

      const local = GameApiService.getLocalPlayerFromRoom(latestRoom);
      if (local) {
        setCurrentPlayer(local);
      } else {
        const session = GameApiService.getSession();
        if (session && session.roomCode === code.toUpperCase()) {
          const found = latestRoom.players.find((p) => p.playerId === session.playerId);
          if (found) setCurrentPlayer(found);
        }
      }

      if (latestRoom.status === 'ROUND_SUMMARY' || latestRoom.status === 'MATCH_COMPLETED') {
        navigate(`/room/${code}/round-summary`);
        return;
      }
      if (latestRoom.status === 'ROLE_REVEAL') {
        navigate(`/room/${code}/role-reveal`);
        return;
      }
      if (latestRoom.status === 'DISCUSSION') {
        navigate(`/room/${code}/discussion`);
        return;
      }
      if (latestRoom.status === 'REMATCH_PENDING' || latestRoom.status === 'REMATCH_READY') {
        navigate(`/room/${code}/rematch`);
        return;
      }
      if (latestRoom.status === 'CLOSED' || latestRoom.status === 'EXPIRED') {
        setRoom(null);
        setActionError(
          latestRoom.status === 'CLOSED'
            ? 'This mission room has been closed by the host.'
            : 'This mission room has expired due to inactivity.'
        );
        setIsLoading(false);
        return;
      }
      if (latestRoom.gameMode !== 'duel' && latestRoom.status === 'VOTING') {
        navigate(`/room/${code}/voting`);
        return;
      }

      const duelRes = await GameApiService.getDuelGuess(code);
      if (!isMountedRef.current) return;

      if (!duelRes.success || !duelRes.data) {
        consecutiveFailuresRef.current++;
        if (duelRes.code === 'DUEL_GUESS_NOT_FOUND' || duelRes.code === 'UNAUTHORIZED') {
          setNetworkStatus('error');
          isNetworkErrorRef.current = true;
          setActionError(duelRes.error || 'Unable to access Duel Guess dossier.');
          setIsLoading(false);
          return;
        }
        setNetworkStatus(consecutiveFailuresRef.current >= 3 ? 'error' : 'reconnecting');
        if (consecutiveFailuresRef.current >= 3) {
          isNetworkErrorRef.current = true;
          setActionError(duelRes.error || 'Temporary connection issue. Retrying...');
          setIsLoading(false);
        }
        return;
      }

      consecutiveFailuresRef.current = 0;
      setNetworkStatus('connected');
      if (isNetworkErrorRef.current) {
        isNetworkErrorRef.current = false;
        setActionError(null);
      }

      applyDuelState(duelRes.data.duelGuess);
      setIsLoading(false);
    } catch {
      if (!isMountedRef.current) return;
      consecutiveFailuresRef.current++;
      setNetworkStatus(consecutiveFailuresRef.current >= 3 ? 'error' : 'reconnecting');
      if (consecutiveFailuresRef.current >= 3) {
        isNetworkErrorRef.current = true;
        setActionError('Network interruption synchronizing duel phase. Retrying...');
        setIsLoading(false);
      }
    } finally {
      isPollingRef.current = false;
    }
  }, [code, navigate, applyDuelState]);

  useEffect(() => {
    isMountedRef.current = true;
    void fetchDuelState();
    const interval = setInterval(fetchDuelState, 2000);
    return () => {
      isMountedRef.current = false;
      clearInterval(interval);
    };
  }, [fetchDuelState]);

  useEffect(() => {
    if (!duelGuess) return;

    const updateTimer = () => {
      const endMs = new Date(duelGuess.endTime).getTime();
      const diffSec = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
      setRemainingSeconds(diffSec);

      if (
        diffSec === 0 &&
        duelGuess.status === 'ACTIVE' &&
        triggeredExpiryIdRef.current !== duelGuess.duelGuessId
      ) {
        triggeredExpiryIdRef.current = duelGuess.duelGuessId;
        void fetchDuelState();
      }
    };

    updateTimer();
    const timerInterval = setInterval(updateTimer, 500);
    return () => clearInterval(timerInterval);
  }, [duelGuess, fetchDuelState]);

  const handleConfirmSubmission = async () => {
    if (!code || !confirmMode || isSubmitting) return;
    triggerHaptic('confirm');
    setIsSubmitting(true);
    isNetworkErrorRef.current = false;
    setActionError(null);

    const res =
      confirmMode === 'abstain'
        ? await GameApiService.submitDuelGuess(code, { abstain: true })
        : await GameApiService.submitDuelGuess(code, { guess: guessInput.trim() });

    if (!isMountedRef.current) return;
    setIsSubmitting(false);
    setConfirmMode(null);

    if (!res.success || !res.data) {
      setActionError(res.error || 'Failed to transmit guess.');
      void fetchDuelState();
      return;
    }

    applyDuelState(res.data.duelGuess);
  };

  const handleProceedToSummary = async () => {
    if (!code || isApplyingScores) return;
    setIsApplyingScores(true);
    try {
      await GameApiService.applyRoundScoring(code);
    } catch {
      // Summary screen will retry scoring if still pending
    } finally {
      if (isMountedRef.current) {
        setIsApplyingScores(false);
        navigate(`/room/${code}/round-summary`);
      }
    }
  };

  const handleLeave = async () => {
    if (code) {
      await GameApiService.leaveRoom(code);
    }
    navigate('/');
  };

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <LoadingSpinner size="lg" label="INITIALIZING DUEL FINAL GUESS PROTOCOL..." />
      </div>
    );
  }

  if (!room || !currentPlayer || !duelGuess) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <Card variant="default" className="p-6 space-y-4 border-agency-warning/50">
          <AlertTriangle className="w-10 h-10 text-agency-warning mx-auto" />
          <h2 className="text-xl font-bold text-white">Duel Link Severed</h2>
          <p className="text-xs text-agency-muted leading-relaxed">
            {actionError || 'Unable to connect to the active Duel Guess session.'}
          </p>
          <Button variant="secondary" size="md" fullWidth onClick={handleLeave}>
            RETURN TO BASE
          </Button>
        </Card>
      </div>
    );
  }

  const isCompleted = duelGuess.status === 'COMPLETED';
  const isActive = duelGuess.status === 'ACTIVE';
  const isImposter = duelGuess.viewerRole === 'IMPOSTER';
  const isTimeExpired = remainingSeconds <= 0;
  const isTimeCritical = remainingSeconds <= 10 && remainingSeconds > 0;
  const isTimeWarning = remainingSeconds <= 20 && remainingSeconds > 10;

  const timerColorClass = isTimeExpired
    ? 'text-agency-warning border-agency-warning/50 bg-agency-warning/10'
    : isTimeCritical
      ? 'text-agency-warning border-agency-warning/60 bg-agency-warning/10 animate-pulse'
      : isTimeWarning
        ? 'text-agency-amber border-agency-amber/50 bg-agency-amber/10'
        : 'text-agency-accent border-agency-accent/50 bg-agency-accent/10';

  const revealedImposter = duelGuess.revealedImposterId
    ? room.players.find((p) => p.playerId === duelGuess.revealedImposterId)
    : null;

  const outcomeLabel =
    duelGuess.reason === 'CORRECT_GUESS'
      ? 'IMPOSTER CRACKED THE SECRET WORD'
      : duelGuess.reason === 'INCORRECT_GUESS'
        ? 'INCORRECT GUESS — COVER BLOWN'
        : duelGuess.reason === 'TIMEOUT'
          ? 'TIME EXPIRED — NO GUESS SUBMITTED'
          : 'IMPOSTER ABSTAINED — AGENT VICTORY';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-agency-border">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-agency-surface border border-agency-border flex items-center justify-center">
            <Swords className="w-5 h-5 text-agency-accent" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-extrabold tracking-widest text-white">
                SECRET AGENT
              </span>
              <Badge variant="warning" size="sm" withDot>
                ROUND {duelGuess.roundNumber} // DUEL FINAL GUESS
              </Badge>
            </div>
            <span className="text-[10px] font-mono text-agency-muted">
              ROOM: {room.roomCode} • 1-ON-1 SERVER-VERIFIED RESOLUTION
            </span>
          </div>
        </div>

        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono ${
            networkStatus === 'connected'
              ? 'border-agency-accent/40 bg-agency-accent/5 text-agency-accent'
              : 'border-agency-warning/40 bg-agency-warning/5 text-agency-warning'
          }`}
        >
          {networkStatus === 'connected' ? (
            <Wifi className="w-3.5 h-3.5" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 animate-pulse" />
          )}
          <span className="text-[10px] uppercase">{networkStatus}</span>
        </div>
      </div>

      {/* Action Error */}
      {actionError && (
        <div className="p-3 bg-agency-warning/10 border border-agency-warning/40 rounded-lg flex items-center justify-between gap-3 text-xs text-agency-warning font-mono">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              isNetworkErrorRef.current = false;
              setActionError(null);
            }}
            className="text-agency-muted hover:text-white uppercase text-[10px] shrink-0"
          >
            DISMISS
          </button>
        </div>
      )}

      {/* Server-Authoritative Countdown */}
      <Card variant="default" className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-3 rounded-xl border flex items-center gap-2 ${timerColorClass}`}>
              <Clock className="w-5 h-5 shrink-0" />
              <span className="font-mono text-2xl font-black tracking-wider">
                {String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:
                {String(remainingSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-white uppercase flex items-center gap-2">
                <span>DUEL GUESS WINDOW</span>
                {isCompleted ? (
                  <Badge variant="classified" size="sm">RESOLVED</Badge>
                ) : isTimeExpired ? (
                  <Badge variant="danger" size="sm">EXPIRED</Badge>
                ) : (
                  <Badge variant="warning" size="sm" withDot>1 ATTEMPT</Badge>
                )}
              </div>
              <span className="text-[10px] font-mono text-agency-muted">
                {isCompleted
                  ? 'Outcome verified by agency server.'
                  : 'Timeout automatically awards the round to the Secret Agent.'}
              </span>
            </div>
          </div>

          <Badge variant={isImposter ? 'danger' : 'classified'} size="md">
            YOUR ROLE: {isImposter ? 'IMPOSTER' : 'AGENT'}
          </Badge>
        </div>

        <div className="mt-4 w-full h-1.5 bg-agency-surface rounded-full overflow-hidden border border-agency-border/60">
          <div
            className={`h-full transition-all duration-500 ${
              isTimeCritical || isTimeExpired
                ? 'bg-agency-warning'
                : isTimeWarning
                  ? 'bg-agency-amber'
                  : 'bg-agency-accent'
            }`}
            style={{
              width: `${Math.min(100, Math.max(0, (remainingSeconds / duelGuess.durationSeconds) * 100))}%`,
            }}
          />
        </div>
      </Card>

      {/* ACTIVE: IMPOSTER VIEW */}
      {isActive && isImposter && (
        <Card variant="elevated" withReticle className="p-6 sm:p-8 space-y-6 border-agency-warning/50">
          <div className="space-y-2 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <Badge variant="danger" size="sm">
                FINAL ATTEMPT // 1 GUESS ONLY
              </Badge>
              <span className="text-[10px] font-mono text-agency-muted">
                CASE-INSENSITIVE MATCH
              </span>
            </div>
            <h2 className="text-2xl font-black text-white tracking-tight">
              Crack the Secret Word
            </h2>
            <p className="text-xs sm:text-sm text-agency-muted leading-relaxed">
              Analyze the interrogation clues and submit your single guess. A correct match wins you{' '}
              <strong className="text-agency-accent">+2 PTS</strong>. Any wrong guess, abstention, or timeout awards the Agent{' '}
              <strong className="text-white">+1 PT</strong>.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!guessInput.trim() || !duelGuess.canSubmitGuess || isTimeExpired) return;
              setConfirmMode('guess');
            }}
            className="space-y-4"
          >
            <Input
              label="SECRET WORD GUESS"
              placeholder="Enter your single guess..."
              value={guessInput}
              onChange={(e) => setGuessInput(e.target.value)}
              maxLength={100}
              disabled={!duelGuess.canSubmitGuess || isSubmitting || isTimeExpired}
              helperText="Locked immediately upon confirmation. You get exactly one attempt."
              leftIcon={<Target className="w-4 h-4" />}
              required
            />

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                disabled={!guessInput.trim() || !duelGuess.canSubmitGuess || isTimeExpired}
                isLoading={isSubmitting && confirmMode === 'guess'}
                leftIcon={<Lock className="w-4 h-4" />}
              >
                LOCK IN FINAL GUESS
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                disabled={!duelGuess.canSubmitGuess || isSubmitting || isTimeExpired}
                onClick={() => setConfirmMode('abstain')}
              >
                ABSTAIN
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* ACTIVE: AGENT VIEW */}
      {isActive && !isImposter && (
        <Card variant="elevated" withReticle className="p-6 sm:p-10 text-center space-y-5 border-agency-accent/40">
          <div className="w-14 h-14 rounded-2xl bg-agency-accent/10 border border-agency-accent/40 flex items-center justify-center mx-auto">
            <Radio className="w-7 h-7 text-agency-accent animate-pulse" />
          </div>
          <div className="space-y-2">
            <Badge variant="classified" size="md" withDot>
              AWAITING IMPOSTER GUESS
            </Badge>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              The Imposter Is Making Their Final Attempt
            </h2>
            <p className="text-xs sm:text-sm text-agency-muted max-w-md mx-auto leading-relaxed">
              Your mission intel is sealed. The Imposter has one shot to deduce the secret word before the clock hits zero.
              If they miss or run out of time, you win this round (+1 PT).
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-agency-surface border border-agency-border text-[11px] font-mono text-agency-muted">
            <Lock className="w-3.5 h-3.5 text-agency-accent" />
            <span>Guess remains classified until server resolution</span>
          </div>
        </Card>
      )}

      {/* COMPLETED: SYNCHRONIZED RESULT */}
      {isCompleted && (
        <div className="space-y-6">
          <div
            className={`p-6 sm:p-8 rounded-2xl border text-center space-y-4 ${
              duelGuess.outcome === 'AGENTS_WIN'
                ? 'bg-agency-accent/10 border-agency-accent shadow-glow-sm'
                : 'bg-agency-warning/10 border-agency-warning shadow-[0_0_25px_rgba(239,68,68,0.2)]'
            }`}
          >
            <div className="inline-flex p-3 rounded-2xl bg-agency-surface border border-agency-border">
              {duelGuess.outcome === 'AGENTS_WIN' ? (
                <Shield className="w-10 h-10 text-agency-accent" />
              ) : (
                <ShieldAlert className="w-10 h-10 text-agency-warning" />
              )}
            </div>

            <div className="space-y-1.5">
              <Badge
                variant={duelGuess.outcome === 'AGENTS_WIN' ? 'classified' : 'danger'}
                size="md"
              >
                {duelGuess.outcome === 'AGENTS_WIN'
                  ? 'AGENT VICTORY (+1 PT)'
                  : 'IMPOSTER VICTORY (+2 PTS)'}
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-mono font-black text-white uppercase tracking-tight">
                {outcomeLabel}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card variant="default" className="p-4 space-y-1.5">
              <span className="text-[10px] font-mono text-agency-muted uppercase">
                SECRET WORD
              </span>
              <div className="text-lg font-mono font-black text-agency-accent">
                {duelGuess.revealedSecretWord || '—'}
              </div>
              <span className="text-[10px] font-mono text-agency-muted">
                {duelGuess.revealedCategory}
              </span>
            </Card>

            <Card variant="default" className="p-4 space-y-1.5">
              <span className="text-[10px] font-mono text-agency-muted uppercase">
                IMPOSTER GUESS
              </span>
              <div className="text-lg font-mono font-black text-white break-words">
                {duelGuess.revealedGuess ? `"${duelGuess.revealedGuess}"` : 'NO GUESS'}
              </div>
              <span className="text-[10px] font-mono text-agency-muted">
                {duelGuess.reason?.replace('_', ' ')}
              </span>
            </Card>

            <Card variant="default" className="p-4 space-y-1.5">
              <span className="text-[10px] font-mono text-agency-muted uppercase">
                ROUND IMPOSTER
              </span>
              {revealedImposter ? (
                <div className="flex items-center gap-2.5 pt-1">
                  <span className="text-2xl select-none">
                    {getAvatarById(revealedImposter.avatarId).symbol}
                  </span>
                  <div className="overflow-hidden">
                    <div className="font-mono text-sm font-bold text-white truncate">
                      {revealedImposter.displayName}
                    </div>
                    <span className="text-[10px] font-mono text-agency-warning">
                      IMPOSTER
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-sm font-mono text-agency-muted">—</div>
              )}
            </Card>
          </div>

          <div className="p-4 rounded-xl bg-agency-surface/60 border border-agency-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
            <span className="text-agency-muted">
              <strong className="text-agency-accent">DUEL ROUND COMPLETE:</strong> Proceed to official round summary and scoreboard.
            </span>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleLeave}
                leftIcon={<ArrowLeft className="w-4 h-4" />}
              >
                LEAVE
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleProceedToSummary}
                isLoading={isApplyingScores}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                VIEW ROUND SUMMARY
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <Card variant="elevated" className="max-w-md w-full p-6 space-y-5 border-agency-warning/60">
            <div className="flex items-center gap-3 text-agency-warning">
              <div className="p-2.5 rounded-xl bg-agency-warning/10 border border-agency-warning/40">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-mono text-sm font-bold text-white uppercase">
                  {confirmMode === 'abstain' ? 'CONFIRM ABSTENTION' : 'CONFIRM FINAL GUESS'}
                </h3>
                <span className="text-[10px] font-mono text-agency-muted">
                  SINGLE ATTEMPT — IRREVERSIBLE
                </span>
              </div>
            </div>

            {confirmMode === 'abstain' ? (
              <p className="text-xs text-agency-muted leading-relaxed">
                Abstaining ends your turn immediately and awards this round to the{' '}
                <strong className="text-white">Secret Agent (+1 PT)</strong>.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-agency-muted leading-relaxed">
                  Lock in this secret word guess? You cannot submit a second attempt.
                </p>
                <div className="p-3 bg-agency-surface rounded-lg border border-agency-border text-center font-mono text-base font-black text-agency-accent break-words">
                  "{guessInput.trim()}"
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <Button
                variant="secondary"
                size="md"
                fullWidth
                disabled={isSubmitting}
                onClick={() => setConfirmMode(null)}
              >
                CANCEL
              </Button>
              <Button
                variant={confirmMode === 'abstain' ? 'danger' : 'primary'}
                size="md"
                fullWidth
                isLoading={isSubmitting}
                onClick={handleConfirmSubmission}
              >
                {confirmMode === 'abstain' ? 'FORFEIT ROUND' : 'SUBMIT & SEAL'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

export default DuelGuess;
