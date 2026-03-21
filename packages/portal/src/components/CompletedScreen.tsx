/**
 * Completed tentti screen — shown when the session is finalized.
 *
 * Displays the full read-only transcript using the ChatTranscript
 * component, session summary (dates, finalization reason, message count,
 * language), and a link to the candidate's public page.
 *
 * No ability to send messages, start a new session, or modify anything.
 */

import { useEffect, useRef } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { SESSION_STATES } from '@vaalitentti/shared/constants';
import { useSessionStore } from '@/store/session-store';
import { ChatTranscript } from './ChatTranscript';
import { LoadingBlock } from './LoadingBlock';

initI18n();

export function CompletedScreen() {
  const status = useSessionStore((s) => s.status);
  const session = useSessionStore((s) => s.session);
  const messages = useSessionStore((s) => s.messages);
  const loading = useSessionStore((s) => s.loading);
  const error = useSessionStore((s) => s.error);
  const resumeSession = useSessionStore((s) => s.resumeSession);
  const hasFetchedTranscript = useRef(false);

  // Load the full transcript once when the completed screen mounts
  useEffect(() => {
    if (status && !hasFetchedTranscript.current && !loading) {
      hasFetchedTranscript.current = true;
      resumeSession();
    }
  }, [status, loading, resumeSession]);

  if (loading) {
    return <LoadingBlock message={t('portal.status.connecting')} />;
  }

  if (!status) {
    return null;
  }

  const finalizationMessage = getFinalizationMessage(status.state);
  const candidateSlug = session?.candidateSlug ?? '';

  return (
    <div className="mx-auto max-w-4xl px-4 py-8" data-testid="completed-screen">
      {/* Title */}
      <h1 className="mb-4 text-4xl">{t('portal.completed.title')}</h1>

      {/* Finalization reason */}
      <div className="mb-6 border-l-[4px] border-l-accent-yellow bg-brutal-darker p-4">
        <p className="text-base font-bold text-accent-yellow">{finalizationMessage}</p>
      </div>

      {/* Session summary grid */}
      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
        <SummaryItem
          label={t('portal.completed.summaryStarted')}
          value={formatDate(status.createdAt)}
        />
        <SummaryItem
          label={t('portal.completed.summaryEnded')}
          value={status.finalizedAt ? formatDate(status.finalizedAt) : '—'}
        />
        <SummaryItem
          label={t('portal.completed.summaryHowEnded')}
          value={getFinalizationReasonLabel(status.state)}
        />
        <SummaryItem
          label={t('portal.completed.summaryMessages')}
          value={String(status.messageCount)}
        />
        <SummaryItem
          label={t('portal.completed.summaryLanguage')}
          value={status.language.toUpperCase()}
        />
      </div>

      {/* Publication confirmation */}
      <p className="mb-6 text-base text-brutal-light">{t('portal.completed.description')}</p>

      {/* Link to public page */}
      {candidateSlug && (
        <div className="mb-8">
          <a
            href={`/candidates/${candidateSlug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block border-[3px] border-accent-yellow px-6 py-3 text-sm font-bold uppercase tracking-wider text-accent-yellow transition-colors hover:bg-accent-yellow hover:text-brutal-black"
          >
            {t('portal.completed.viewPublicPage')}
          </a>
        </div>
      )}

      {/* Thank you */}
      <p className="mb-8 text-sm italic text-brutal-muted">{t('portal.completed.thankYou')}</p>

      {/* Error */}
      {error && (
        <div className="mb-6 border-[3px] border-accent-red bg-brutal-darker p-4">
          <p className="text-sm font-bold text-accent-red">{error}</p>
        </div>
      )}

      {/* Full transcript */}
      {messages.length > 0 && (
        <div>
          <h2 className="mb-4 text-2xl">{t('portal.completed.viewTranscript')}</h2>
          <div className="border-[3px] border-brutal-gray">
            <ChatTranscript messages={messages} />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Helper Components ──────────────────────────────────────────────

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-[2px] border-brutal-gray bg-brutal-darker p-4">
      <p className="mb-1 text-xs font-bold uppercase tracking-widest text-brutal-muted">{label}</p>
      <p className="text-base font-bold text-brutal-light">{value}</p>
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────

function getFinalizationMessage(state: string): string {
  switch (state) {
    case SESSION_STATES.FINALIZED_BY_CANDIDATE:
      return t('portal.session.finalizedByCandidate');
    case SESSION_STATES.TIMED_OUT_RESPONSE:
      return t('portal.session.finalizedByTimeout');
    case SESSION_STATES.TIMED_OUT_HARD_LIMIT:
      return t('portal.session.finalizedByHardLimit');
    default:
      return t('portal.session.finalized');
  }
}

function getFinalizationReasonLabel(state: string): string {
  switch (state) {
    case SESSION_STATES.FINALIZED_BY_CANDIDATE:
      return t('candidatePage.transcript.endedByCandidate');
    case SESSION_STATES.TIMED_OUT_RESPONSE:
      return t('candidatePage.transcript.endedByTimeout');
    case SESSION_STATES.TIMED_OUT_HARD_LIMIT:
      return t('candidatePage.transcript.endedByHardLimit');
    default:
      return t('portal.session.finalized');
  }
}

function formatDate(iso: string): string {
  try {
    const date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
    return date.toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
