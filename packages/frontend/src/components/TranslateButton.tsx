'use client';

import { useState, useCallback } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * The joke "translate" button.
 *
 * Looks like a language/translation button (globe icon, "Translate" label)
 * to entice visitors into clicking it. Instead of translating, it shows
 * a humorous Finnish roast message telling them to use ChatGPT.
 *
 * The joke text is sourced from the i18n system (translateButton.joke).
 */
export function TranslateButton() {
  const [showJoke, setShowJoke] = useState(false);

  const handleClick = useCallback(() => {
    setShowJoke(true);
  }, []);

  const handleDismiss = useCallback(() => {
    setShowJoke(false);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="border-[3px] border-brutal-gray bg-brutal-dark px-3 py-1 text-xs font-bold uppercase tracking-wider text-brutal-light hover:border-accent-yellow hover:text-accent-yellow md:px-4 md:py-2 md:text-sm"
        style={{ fontFamily: 'var(--font-body)' }}
        aria-label={t('translateButton.label')}
        data-testid="translate-button"
      >
        {t('translateButton.label')}
      </button>

      {/* Joke overlay */}
      {showJoke && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-brutal-black/90 p-4"
          onClick={handleDismiss}
          role="dialog"
          aria-modal="true"
          aria-label="Translation"
          data-testid="translate-joke-overlay"
        >
          <div
            className="max-w-lg border-[6px] border-accent-red bg-brutal-black p-6 md:p-10"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fake translation header */}
            <div className="mb-4 flex items-center gap-2 border-b-[3px] border-brutal-gray pb-4">
              <span className="text-2xl">🌐</span>
              <span
                className="text-xs font-bold uppercase tracking-wider text-brutal-muted"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                ENGLISH → SUOMI
              </span>
            </div>

            {/* The joke message */}
            <p
              className="mb-8 text-lg leading-relaxed text-accent-yellow md:text-xl"
              style={{ fontFamily: 'var(--font-body)' }}
              data-testid="translate-joke-message"
            >
              {t('translateButton.joke')}
            </p>

            {/* Dismiss button */}
            <button
              type="button"
              onClick={handleDismiss}
              className="w-full border-[3px] border-accent-red bg-brutal-dark px-6 py-3 text-sm font-bold uppercase tracking-wider text-accent-red hover:bg-accent-red hover:text-brutal-black"
              style={{ fontFamily: 'var(--font-body)' }}
              data-testid="translate-dismiss-button"
            >
              {t('translateButton.dismiss')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
