/**
 * P0 Fix 02: Server-Authoritative Duel Mode (2-Player) Secret Word Guess Engine
 *
 * Replaces the mathematically broken 1-1 voting deadlock in 2-player Duel Mode.
 * Flow:
 * 1. After discussion concludes (or expires), Host initiates DUEL_GUESS.
 * 2. Only the assigned Imposter receives one opportunity to guess the secret word
 *    (or explicitly abstain).
 * 3. Correct guess (NFKC-normalized, trimmed, collapsed whitespace, case-insensitive)
 *    => IMPOSTER_WIN (+2 points to Imposter).
 * 4. Incorrect guess, abstention, or server-side timeout
 *    => AGENTS_WIN (+1 point to Agent).
 * 5. Secret word, Imposter identity, and submitted guess are strictly withheld
 *    from all public payloads and API responses until status === 'COMPLETED'.
 */

import crypto from 'crypto';
import {
  ApiResponse,
  DuelGuessView,
  InternalDuelGuessState,
  InternalRoom,
  PublicDuelGuessState,
  StartDuelGuessPayload,
  GetDuelGuessPayload,
  SubmitDuelGuessPayload,
} from '../types/game';
import { RoomStorage } from './storage';

const DUEL_GUESS_DURATION_SECONDS = 45;
const MAX_GUESS_LENGTH = 100;

export class DuelManager {
  /**
   * Constant-time session token comparison.
   */
  private static tokensMatch(expected: string, provided: string): boolean {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * Safely normalize a secret word or player guess for server-side comparison.
   */
  static normalizeWord(input: string): string {
    return input
      .normalize('NFKC')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  /**
   * Sanitize internal duel guess state for public responses.
   * Never exposes secret word, imposter identity, or submitted guess while ACTIVE.
   */
  static sanitizeDuelGuessState(internal: InternalDuelGuessState): PublicDuelGuessState {
    const base: PublicDuelGuessState = {
      duelGuessId: internal.duelGuessId,
      roundId: internal.roundId,
      roundNumber: internal.roundNumber,
      status: internal.status,
      hasSubmitted: internal.hasSubmitted,
      submittedAt: internal.submittedAt,
      startTime: internal.startTime,
      endTime: internal.endTime,
      durationSeconds: internal.durationSeconds,
      version: internal.version,
    };

    if (internal.status === 'COMPLETED') {
      base.outcome = internal.outcome;
      base.reason = internal.reason;
      base.revealedImposterId = internal.revealedImposterId;
      base.revealedGuess = internal.revealedGuess;
      base.revealedSecretWord = internal.revealedSecretWord;
      base.revealedCategory = internal.revealedCategory;
    }

    return base;
  }

  /**
   * Build authenticated per-player view without leaking secrets prior to completion.
   */
  private static buildViewerState(
    room: InternalRoom,
    duelGuess: InternalDuelGuessState,
    viewerPlayerId: string
  ): DuelGuessView {
    const viewerRole = room.currentRound?.playerRoles[viewerPlayerId] || 'AGENT';
    const isExpired = Date.now() >= new Date(duelGuess.endTime).getTime();
    const canSubmitGuess =
      viewerRole === 'IMPOSTER' &&
      duelGuess.imposterPlayerId === viewerPlayerId &&
      duelGuess.status === 'ACTIVE' &&
      !duelGuess.hasSubmitted &&
      !isExpired;

    return {
      ...this.sanitizeDuelGuessState(duelGuess),
      viewerRole,
      canSubmitGuess,
    };
  }

  /**
   * Finalize an expired ACTIVE duel guess phase as AGENTS_WIN (TIMEOUT).
   */
  private static finalizeTimeout(room: InternalRoom, duelGuess: InternalDuelGuessState): void {
    const round = room.currentRound;
    duelGuess.status = 'COMPLETED';
    duelGuess.outcome = 'AGENTS_WIN';
    duelGuess.reason = 'TIMEOUT';
    duelGuess.revealedImposterId = duelGuess.imposterPlayerId;
    duelGuess.revealedGuess = null;
    duelGuess.revealedSecretWord = round?.secretWord;
    duelGuess.revealedCategory = round?.selectedCategory;
    duelGuess.version += 1;
    if (round) {
      round.status = 'COMPLETED';
    }
  }

  /**
   * Start the Duel Secret Word Guess phase (Host only, Duel Mode only, after discussion completes/expires).
   */
  static async startDuelGuess(
    payload: StartDuelGuessPayload
  ): Promise<ApiResponse<{ duelGuess: DuelGuessView }>> {
    if (!payload.roomCode || !payload.playerId || !payload.sessionToken) {
      return { success: false, error: 'Invalid parameters', code: 'INVALID_PARAMETERS' };
    }
    const cleanCode = payload.roomCode.trim().toUpperCase();

    let retries = 0;
    while (retries < 3) {
      retries++;
      const { room: currentRoom, version } = await RoomStorage.getRoom(cleanCode);
      if (!currentRoom) {
        return { success: false, error: `Room ${cleanCode} not found`, code: 'ROOM_NOT_FOUND' };
      }

      const player = currentRoom.players.find((p) => p.playerId === payload.playerId);
      if (!player || !this.tokensMatch(player.sessionToken, payload.sessionToken)) {
        return { success: false, error: 'Unauthorized operative credentials', code: 'UNAUTHORIZED' };
      }

      if (currentRoom.gameMode !== 'duel') {
        return {
          success: false,
          error: 'Duel Guess phase is only available in 2-player Duel Mode.',
          code: 'NOT_DUEL_MODE',
        };
      }

      if (!player.isHost || currentRoom.hostPlayerId !== player.playerId) {
        return {
          success: false,
          error: 'Only the mission leader (host) can initiate the Duel Guess phase.',
          code: 'HOST_ONLY',
        };
      }

      if (!currentRoom.currentRound) {
        return { success: false, error: 'No active round found.', code: 'ROUND_NOT_FOUND' };
      }

      if (currentRoom.players.length !== 2) {
        return {
          success: false,
          error: 'Duel Mode requires exactly 2 operatives.',
          code: 'INVALID_PLAYER_COUNT',
        };
      }

      // Discussion must be completed or expired before Duel Guess starts
      if (!currentRoom.currentDiscussion) {
        return {
          success: false,
          error: 'Discussion must conclude before the Duel Guess phase begins.',
          code: 'DISCUSSION_NOT_FOUND',
        };
      }
      const isDiscussionExpired =
        Date.now() >= new Date(currentRoom.currentDiscussion.endTime).getTime();
      const isDiscussionDone =
        currentRoom.currentDiscussion.status === 'COMPLETED' ||
        currentRoom.currentDiscussion.status === 'EXPIRED' ||
        isDiscussionExpired;

      if (!isDiscussionDone && currentRoom.status === 'DISCUSSION') {
        return {
          success: false,
          error: 'Discussion is still active. Wait until interrogation finishes or expires.',
          code: 'DISCUSSION_STILL_ACTIVE',
        };
      }

      if (currentRoom.currentDuelGuess && currentRoom.currentDuelGuess.roundId === currentRoom.currentRound.roundId) {
        if (currentRoom.currentDuelGuess.status === 'ACTIVE') {
          return {
            success: false,
            error: 'Duel Guess phase is already active for this round.',
            code: 'DUEL_GUESS_ALREADY_ACTIVE',
          };
        }
        return {
          success: false,
          error: 'Duel Guess phase has already concluded for this round.',
          code: 'DUEL_GUESS_ALREADY_COMPLETED',
        };
      }

      const startTime = new Date();
      const endTime = new Date(startTime.getTime() + DUEL_GUESS_DURATION_SECONDS * 1000);
      const duelGuessId = `duel_${crypto.randomBytes(8).toString('hex')}`;

      const newDuelGuess: InternalDuelGuessState = {
        duelGuessId,
        roundId: currentRoom.currentRound.roundId,
        roundNumber: currentRoom.currentRound.roundNumber,
        status: 'ACTIVE',
        hasSubmitted: false,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        durationSeconds: DUEL_GUESS_DURATION_SECONDS,
        version: 1,
        imposterPlayerId: currentRoom.currentRound.imposterPlayerId,
      };

      const updatedRoom: InternalRoom = {
        ...currentRoom,
        status: 'DUEL_GUESS',
        currentRound: {
          ...currentRoom.currentRound,
          status: 'DUEL_GUESS',
        },
        currentDuelGuess: newDuelGuess,
      };

      const saveResult = await RoomStorage.saveRoom(updatedRoom, { expectedVersion: version });
      if (saveResult.success) {
        return {
          success: true,
          data: {
            duelGuess: this.buildViewerState(updatedRoom, newDuelGuess, player.playerId),
          },
        };
      }
    }

    return {
      success: false,
      error: 'Concurrency conflict starting Duel Guess phase. Please retry.',
      code: 'CONCURRENT_CONFLICT',
    };
  }

  /**
   * Retrieve authenticated viewer's Duel Guess state.
   * Automatically resolves server-side timeout to AGENTS_WIN.
   */
  static async getDuelGuess(
    payload: GetDuelGuessPayload
  ): Promise<ApiResponse<{ duelGuess: DuelGuessView }>> {
    if (!payload.roomCode || !payload.playerId || !payload.sessionToken) {
      return { success: false, error: 'Unauthorized operative credentials', code: 'UNAUTHORIZED' };
    }
    const cleanCode = payload.roomCode.trim().toUpperCase();

    let retries = 0;
    while (retries < 3) {
      retries++;
      const { room: currentRoom, version } = await RoomStorage.getRoom(cleanCode);
      if (!currentRoom) {
        return { success: false, error: `Room ${cleanCode} not found`, code: 'ROOM_NOT_FOUND' };
      }

      const player = currentRoom.players.find((p) => p.playerId === payload.playerId);
      if (!player || !this.tokensMatch(player.sessionToken, payload.sessionToken)) {
        return { success: false, error: 'Unauthorized operative credentials', code: 'UNAUTHORIZED' };
      }

      if (!currentRoom.currentDuelGuess) {
        return { success: false, error: 'Duel Guess state not found.', code: 'DUEL_GUESS_NOT_FOUND' };
      }

      const duelGuess = currentRoom.currentDuelGuess;
      const shouldTimeout =
        duelGuess.status === 'ACTIVE' &&
        Date.now() >= new Date(duelGuess.endTime).getTime();

      if (!shouldTimeout) {
        return {
          success: true,
          data: {
            duelGuess: this.buildViewerState(currentRoom, duelGuess, player.playerId),
          },
        };
      }

      this.finalizeTimeout(currentRoom, duelGuess);
      const saveResult = await RoomStorage.saveRoom(currentRoom, { expectedVersion: version });
      if (saveResult.success) {
        return {
          success: true,
          data: {
            duelGuess: this.buildViewerState(currentRoom, duelGuess, player.playerId),
          },
        };
      }
    }

    return {
      success: false,
      error: 'Concurrency conflict updating Duel Guess state. Please retry.',
      code: 'CONCURRENT_CONFLICT',
    };
  }

  /**
   * Submit the Imposter's single secret-word guess (or explicit abstention).
   * Strictly server-authoritative with CAS concurrency protection.
   */
  static async submitDuelGuess(
    payload: SubmitDuelGuessPayload
  ): Promise<ApiResponse<{ duelGuess: DuelGuessView }>> {
    if (!payload.roomCode || !payload.playerId || !payload.sessionToken) {
      return { success: false, error: 'Unauthorized operative credentials', code: 'UNAUTHORIZED' };
    }
    const cleanCode = payload.roomCode.trim().toUpperCase();

    const isAbstain = payload.abstain === true;
    let cleanGuess = '';
    if (!isAbstain) {
      if (typeof payload.guess !== 'string') {
        return { success: false, error: 'Guess must be text.', code: 'INVALID_GUESS' };
      }
      cleanGuess = payload.guess.normalize('NFKC').trim().replace(/\s+/g, ' ');
      if (cleanGuess.length < 1) {
        return { success: false, error: 'Enter a secret word guess before submitting.', code: 'EMPTY_GUESS' };
      }
      if (cleanGuess.length > MAX_GUESS_LENGTH) {
        return {
          success: false,
          error: `Guess cannot exceed ${MAX_GUESS_LENGTH} characters.`,
          code: 'GUESS_TOO_LONG',
        };
      }
    }

    let retries = 0;
    while (retries < 3) {
      retries++;
      const { room: currentRoom, version } = await RoomStorage.getRoom(cleanCode);
      if (!currentRoom) {
        return { success: false, error: `Room ${cleanCode} not found`, code: 'ROOM_NOT_FOUND' };
      }

      const player = currentRoom.players.find((p) => p.playerId === payload.playerId);
      if (!player || !this.tokensMatch(player.sessionToken, payload.sessionToken)) {
        return { success: false, error: 'Unauthorized operative credentials', code: 'UNAUTHORIZED' };
      }

      if (currentRoom.gameMode !== 'duel') {
        return {
          success: false,
          error: 'Duel Guess submission is only valid in Duel Mode.',
          code: 'NOT_DUEL_MODE',
        };
      }

      if (
        currentRoom.status !== 'DUEL_GUESS' ||
        !currentRoom.currentDuelGuess ||
        !currentRoom.currentRound
      ) {
        return {
          success: false,
          error: 'Duel Guess phase is not currently active.',
          code: 'DUEL_GUESS_NOT_ACTIVE',
        };
      }

      const duelGuess = currentRoom.currentDuelGuess;
      const round = currentRoom.currentRound;

      // Authoritative deadline enforcement before accepting submission
      if (
        duelGuess.status === 'ACTIVE' &&
        Date.now() >= new Date(duelGuess.endTime).getTime()
      ) {
        this.finalizeTimeout(currentRoom, duelGuess);
        const timeoutSave = await RoomStorage.saveRoom(currentRoom, { expectedVersion: version });
        if (timeoutSave.success) {
          return {
            success: false,
            error: 'Guess deadline has expired. The Agent wins this round.',
            code: 'DUEL_GUESS_EXPIRED',
          };
        }
        continue;
      }

      if (duelGuess.status !== 'ACTIVE' || duelGuess.hasSubmitted) {
        return {
          success: false,
          error: 'A guess has already been submitted and locked for this round.',
          code: 'DUPLICATE_GUESS',
        };
      }

      // Strictly authorize ONLY the server-assigned Imposter
      const role = round.playerRoles[player.playerId];
      if (role !== 'IMPOSTER' || duelGuess.imposterPlayerId !== player.playerId) {
        return {
          success: false,
          error: 'Only the assigned Imposter may submit a secret word guess.',
          code: 'NOT_IMPOSTER',
        };
      }

      const nowIso = new Date().toISOString();
      let outcome: 'AGENTS_WIN' | 'IMPOSTER_WIN' = 'AGENTS_WIN';
      let reason: InternalDuelGuessState['reason'] = 'INCORRECT_GUESS';
      let recordedGuess: string | null = null;

      if (isAbstain) {
        outcome = 'AGENTS_WIN';
        reason = 'ABSTAINED';
        recordedGuess = null;
      } else {
        recordedGuess = cleanGuess;
        const isCorrect =
          this.normalizeWord(cleanGuess) === this.normalizeWord(round.secretWord);
        if (isCorrect) {
          outcome = 'IMPOSTER_WIN';
          reason = 'CORRECT_GUESS';
        } else {
          outcome = 'AGENTS_WIN';
          reason = 'INCORRECT_GUESS';
        }
      }

      const updatedDuelGuess: InternalDuelGuessState = {
        ...duelGuess,
        status: 'COMPLETED',
        hasSubmitted: true,
        submittedAt: nowIso,
        submittedGuess: recordedGuess,
        outcome,
        reason,
        revealedImposterId: duelGuess.imposterPlayerId,
        revealedGuess: recordedGuess,
        revealedSecretWord: round.secretWord,
        revealedCategory: round.selectedCategory,
        version: duelGuess.version + 1,
      };

      const updatedRoom: InternalRoom = {
        ...currentRoom,
        currentRound: {
          ...round,
          status: 'COMPLETED',
        },
        currentDuelGuess: updatedDuelGuess,
      };

      const saveResult = await RoomStorage.saveRoom(updatedRoom, { expectedVersion: version });
      if (saveResult.success) {
        return {
          success: true,
          data: {
            duelGuess: this.buildViewerState(updatedRoom, updatedDuelGuess, player.playerId),
          },
        };
      }
      // Retry on concurrent CAS conflict so duplicate parallel guesses yield exactly one winner
    }

    return {
      success: false,
      error: 'Concurrency conflict submitting Duel guess. Please retry.',
      code: 'CONCURRENT_CONFLICT',
    };
  }
}
