/**
 * Portal application — root component with routing logic.
 *
 * Determines which screen to show based on:
 * 1. Auth state — no candidate selected → dev auth selector
 * 2. Session state — fetched from backend status endpoint:
 *    - No session → start screen
 *    - Active session → chat screen (step 017)
 *    - Finalized session → completed screen
 *
 * All state management via Zustand stores (auth-store, session-store).
 * All text sourced from i18n.
 */

import { useEffect } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { useAuthStore } from '@/store/auth-store';
import { useSessionStore } from '@/store/session-store';
import { PortalHeader } from '@/components/PortalHeader';
import { DevAuthSelector } from '@/components/DevAuthSelector';
import { StartScreen } from '@/components/StartScreen';
import { ChatScreen } from '@/components/ChatScreen';
import { CompletedScreen } from '@/components/CompletedScreen';
import { LoadingBlock } from '@/components/LoadingBlock';

initI18n();

export function App() {
  const candidateSlug = useAuthStore((s) => s.candidateSlug);
  const screen = useSessionStore((s) => s.screen);
  const error = useSessionStore((s) => s.error);
  const checkStatus = useSessionStore((s) => s.checkStatus);
  const reset = useSessionStore((s) => s.reset);
  const setError = useSessionStore((s) => s.setError);

  // When the candidate slug changes, check session status
  useEffect(() => {
    if (candidateSlug) {
      reset();
      checkStatus();
    } else {
      reset();
    }
  }, [candidateSlug]); // eslint-disable-line

  // No auth identity — show the dev auth selector (no header)
  if (!candidateSlug) {
    return <DevAuthSelector />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-brutal-black text-brutal-white">
      <PortalHeader />

      <main className="flex-1">
        {/* Global error banner (shown alongside content) */}
        {error && screen !== 'loading' && (
          <div className="brutal-container py-4">
            <div className="flex items-center justify-between border-[3px] border-accent-red bg-brutal-darker p-4">
              <p className="text-sm font-bold text-accent-red">{error}</p>
              <button
                onClick={() => setError(null)}
                className="ml-4 text-xs font-bold uppercase tracking-widest text-brutal-muted hover:text-brutal-pure-white"
              >
                {t('common.buttons.close')}
              </button>
            </div>
          </div>
        )}

        {/* Screen routing based on session state */}
        {screen === 'loading' && (
          <LoadingBlock message={t('portal.status.connecting')} />
        )}
        {screen === 'start' && <StartScreen />}
        {screen === 'chat' && <ChatScreen />}
        {screen === 'completed' && <CompletedScreen />}
      </main>

      {/* Footer */}
      <footer className="border-t-[3px] border-brutal-gray py-4">
        <div className="brutal-container text-center text-xs text-brutal-muted">
          {t('common.siteName')} &mdash; {t('portal.auth.subtitle')}
        </div>
      </footer>
    </div>
  );
}
