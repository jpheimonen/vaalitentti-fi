/**
 * Timeout detection and enforcement service.
 *
 * Implements a two-phase approach to prevent race conditions:
 * 1. **Detection**: Scan active sessions and identify those exceeding timeout thresholds.
 * 2. **Enforcement**: Re-verify each candidate session's state and timestamps before
 *    actually finalizing, to handle the case where a candidate interacts between
 *    detection and enforcement.
 *
 * A post-finalization hook is called for each timed-out session.
 * Step 011 will implement this hook for transcript publication and rebuild triggering.
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TenttiSession, SessionState } from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import { getSessionsByState, getSessionById, updateSessionState } from '../db/dal/sessions.js';
import { isFinalized, getFinalizationReason, isValidTransition } from './state-machine.js';
import type { TimeoutConfig } from './timeout-config.js';

// ─── Types ──────────────────────────────────────────────────────────────────────

/** The reason a session timed out. */
export type TimeoutReason = 'response' | 'hard-limit';

/** A session identified as needing timeout finalization. */
export interface TimedOutSession {
  session: TenttiSession;
  reason: TimeoutReason;
  targetState: SessionState;
}

/** Result of a single finalization attempt. */
export interface FinalizationResult {
  sessionId: string;
  candidateSlug: string;
  reason: TimeoutReason;
  success: boolean;
  /** If skipped, the reason it was skipped. */
  skippedReason?: 'state-changed' | 'activity-updated';
}

/**
 * Post-finalization hook type.
 *
 * Called after a session is successfully finalized due to timeout.
 * Step 011 will implement this for transcript publication and rebuild triggering.
 */
export type PostFinalizationHook = (session: TenttiSession) => Promise<void>;

/** Default no-op post-finalization hook (to be replaced by step 011). */
export const defaultPostFinalizationHook: PostFinalizationHook = async () => {
  // No-op — step 011 will implement transcript publication here
};

// ─── Detection ──────────────────────────────────────────────────────────────────

/**
 * Detect sessions that have exceeded their timeout thresholds.
 *
 * Scans all active sessions and checks:
 * 1. Hard limit: session created more than `hardLimitMs` ago.
 * 2. Response timeout: last activity more than `responseTimeoutMs` ago.
 *
 * When both conditions apply, hard limit takes precedence as the stronger constraint.
 *
 * @returns List of sessions that should be finalized, with reason and target state.
 */
export function detectTimedOutSessions(
  activeSessions: TenttiSession[],
  config: TimeoutConfig,
  now: Date = new Date(),
): TimedOutSession[] {
  const nowMs = now.getTime();
  const timedOut: TimedOutSession[] = [];

  for (const session of activeSessions) {
    const createdAtMs = new Date(session.createdAt).getTime();
    const lastActivityAtMs = new Date(session.lastActivityAt).getTime();

    const exceededHardLimit = nowMs - createdAtMs > config.hardLimitMs;
    const exceededResponseTimeout = nowMs - lastActivityAtMs > config.responseTimeoutMs;

    if (exceededHardLimit) {
      // Hard limit takes precedence over response timeout
      timedOut.push({
        session,
        reason: 'hard-limit',
        targetState: SESSION_STATES.TIMED_OUT_HARD_LIMIT,
      });
    } else if (exceededResponseTimeout) {
      timedOut.push({
        session,
        reason: 'response',
        targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
      });
    }
  }

  return timedOut;
}

// ─── Enforcement ────────────────────────────────────────────────────────────────

/**
 * Finalize a single timed-out session with race condition handling.
 *
 * Before finalizing, re-reads the session from the database to check:
 * 1. The session is still in the expected state (active).
 * 2. The last activity timestamp hasn't been updated (candidate didn't respond).
 *
 * If either condition fails, the session is skipped rather than incorrectly finalized.
 *
 * @returns The result of the finalization attempt.
 */
export async function enforceTimeout(
  db: NodePgDatabase,
  timedOutSession: TimedOutSession,
  config: TimeoutConfig,
  postFinalizationHook: PostFinalizationHook = defaultPostFinalizationHook,
): Promise<FinalizationResult> {
  const { session: detectedSession, reason, targetState } = timedOutSession;
  const now = new Date();

  // Phase 2: Re-verify the session's current state before finalizing
  const currentSession = await getSessionById(db, detectedSession.id);

  if (!currentSession) {
    // Session was deleted — skip silently
    return {
      sessionId: detectedSession.id,
      candidateSlug: detectedSession.candidateSlug,
      reason,
      success: false,
      skippedReason: 'state-changed',
    };
  }

  // Check if the session state has changed since detection
  if (isFinalized(currentSession.state) || currentSession.state !== SESSION_STATES.ACTIVE) {
    console.log(
      `[timeout] Skipping session ${currentSession.id} (candidate: ${currentSession.candidateSlug}): ` +
        `state changed from "${detectedSession.state}" to "${currentSession.state}" since detection.`,
    );
    return {
      sessionId: currentSession.id,
      candidateSlug: currentSession.candidateSlug,
      reason,
      success: false,
      skippedReason: 'state-changed',
    };
  }

  // Check if last activity was updated since detection (candidate responded)
  // For response timeout, check if last activity was updated and is now within the timeout window
  if (reason === 'response') {
    const currentLastActivityMs = new Date(currentSession.lastActivityAt).getTime();
    const nowMs = now.getTime();
    if (nowMs - currentLastActivityMs <= config.responseTimeoutMs) {
      console.log(
        `[timeout] Skipping session ${currentSession.id} (candidate: ${currentSession.candidateSlug}): ` +
          `last activity was updated since detection (response timeout no longer applies).`,
      );
      return {
        sessionId: currentSession.id,
        candidateSlug: currentSession.candidateSlug,
        reason,
        success: false,
        skippedReason: 'activity-updated',
      };
    }
  }

  // For hard limit, check if session was somehow modified (edge case: lastActivity updated but doesn't matter for hard limit)
  // Hard limit is based on creation time, so activity updates don't affect it.
  // But still verify the transition is valid.
  if (!isValidTransition(currentSession.state, targetState)) {
    console.log(
      `[timeout] Skipping session ${currentSession.id} (candidate: ${currentSession.candidateSlug}): ` +
        `invalid transition from "${currentSession.state}" to "${targetState}".`,
    );
    return {
      sessionId: currentSession.id,
      candidateSlug: currentSession.candidateSlug,
      reason,
      success: false,
      skippedReason: 'state-changed',
    };
  }

  // Finalize the session
  const finalizationReason = getFinalizationReason(targetState)!;
  const finalizedSession = await updateSessionState(
    db,
    currentSession.id,
    targetState,
    finalizationReason,
  );

  if (!finalizedSession) {
    return {
      sessionId: currentSession.id,
      candidateSlug: currentSession.candidateSlug,
      reason,
      success: false,
      skippedReason: 'state-changed',
    };
  }

  // Log the finalization action
  console.log(
    `[timeout] Finalized session ${finalizedSession.id} ` +
      `(candidate: ${finalizedSession.candidateSlug}, ` +
      `reason: ${reason}, ` +
      `created: ${finalizedSession.createdAt}, ` +
      `lastActivity: ${finalizedSession.lastActivityAt}, ` +
      `finalizedAt: ${finalizedSession.finalizedAt}).`,
  );

  // Call the post-finalization hook
  try {
    await postFinalizationHook(finalizedSession);
  } catch (hookError) {
    // Log hook errors but don't fail the finalization
    console.error(
      `[timeout] Post-finalization hook failed for session ${finalizedSession.id}: ` +
        `${hookError instanceof Error ? hookError.message : String(hookError)}`,
    );
  }

  return {
    sessionId: finalizedSession.id,
    candidateSlug: finalizedSession.candidateSlug,
    reason,
    success: true,
  };
}

/**
 * Run a single timeout check cycle: detect timed-out sessions and enforce timeouts.
 *
 * This is the main entry point called by the timeout worker on each interval.
 *
 * @returns Array of finalization results.
 */
export async function runTimeoutCheck(
  db: NodePgDatabase,
  config: TimeoutConfig,
  postFinalizationHook: PostFinalizationHook = defaultPostFinalizationHook,
): Promise<FinalizationResult[]> {
  // Phase 1: Get all active sessions
  const activeSessions = await getSessionsByState(db, SESSION_STATES.ACTIVE);

  if (activeSessions.length === 0) {
    return [];
  }

  // Detect which sessions have exceeded their timeouts
  const timedOutSessions = detectTimedOutSessions(activeSessions, config);

  if (timedOutSessions.length === 0) {
    return [];
  }

  // Phase 2: Enforce timeouts one by one (with race condition checks)
  const results: FinalizationResult[] = [];
  for (const timedOut of timedOutSessions) {
    const result = await enforceTimeout(db, timedOut, config, postFinalizationHook);
    results.push(result);
  }

  return results;
}
