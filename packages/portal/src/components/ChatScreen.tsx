/**
 * Chat screen — placeholder for step 017.
 *
 * The full live chat with SSE streaming will be implemented in step 017.
 * For now, this shows a message indicating the session is active and
 * provides a way to end the session.
 */

import { useState } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { useSessionStore } from '@/store/session-store';
import { LoadingBlock } from './LoadingBlock';

initI18n();

export function ChatScreen() {
  const status = useSessionStore((s) => s.status);
  const loading = useSessionStore((s) => s.loading);
  const error = useSessionStore((s) => s.error);
  const endSession = useSessionStore((s) => s.endSession);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleEnd = () => {
    endSession();
  };

  if (loading) {
    return <LoadingBlock message={t('portal.status.endingSession')} />;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      {/* Session active indicator */}
      <div className="mb-6 flex items-center gap-3">
        <div className="h-3 w-3 bg-accent-green brutal-pulse" />
        <span className="text-sm font-bold uppercase tracking-widest text-accent-green">
          {t('portal.session.active')}
        </span>
      </div>

      {/* Session info */}
      {status && (
        <div className="mb-8 border-[3px] border-brutal-gray bg-brutal-darker p-6">
          <p className="text-base text-brutal-light">
            {t('portal.chat.sessionInfo', undefined, {
              date: formatDate(status.createdAt),
            })}
          </p>
          <p className="text-sm text-brutal-muted">
            {t('portal.chat.messageCount', undefined, {
              count: String(status.messageCount),
            })}
          </p>
        </div>
      )}

      {/* Placeholder for step 017 */}
      <div className="mb-8 border-[3px] border-accent-blue bg-brutal-darker p-8 text-center">
        <h3 className="mb-2 text-xl text-accent-blue">Live Chat</h3>
        <p className="text-base text-brutal-muted">
          The live chat interface with SSE streaming will be implemented in step 017.
        </p>
        {status && (
          <p className="mt-2 text-sm text-brutal-muted">
            {t('candidatePage.transcript.language')}: {status.language.toUpperCase()}
          </p>
        )}
      </div>

      {/* Error display */}
      {error && (
        <div className="mb-6 border-[3px] border-accent-red bg-brutal-darker p-4">
          <p className="text-sm font-bold text-accent-red">{error}</p>
        </div>
      )}

      {/* End session */}
      {!showConfirm ? (
        <button
          onClick={() => setShowConfirm(true)}
          className="w-full border-[3px] border-accent-red px-6 py-3 text-sm font-bold uppercase tracking-wider text-accent-red transition-colors hover:bg-accent-red hover:text-brutal-black"
        >
          {t('portal.session.endSession')}
        </button>
      ) : (
        <div className="border-[3px] border-accent-red bg-brutal-darker p-6">
          <h4 className="mb-2 text-lg text-accent-red">
            {t('portal.session.endConfirmTitle')}
          </h4>
          <p className="mb-4 text-sm text-brutal-light">
            {t('portal.session.endConfirmMessage')}
          </p>
          <div className="flex gap-3">
            <button
              onClick={handleEnd}
              className="flex-1 border-[3px] border-accent-red bg-accent-red px-4 py-2 text-sm font-bold uppercase tracking-wider text-brutal-black hover:bg-accent-red-dark"
            >
              {t('portal.session.endConfirmYes')}
            </button>
            <button
              onClick={() => setShowConfirm(false)}
              className="flex-1 border-[3px] border-brutal-gray px-4 py-2 text-sm font-bold uppercase tracking-wider text-brutal-light hover:border-accent-blue"
            >
              {t('portal.session.endConfirmNo')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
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
