'use client';

import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * The joke "translate" button.
 * Visual only in this step — the actual behavior comes in step 015.
 * Brutalist: sharp edges, no border-radius, aggressive colors.
 */
export function TranslateButton() {
  return (
    <button
      type="button"
      className="border-[3px] border-brutal-gray bg-brutal-dark px-3 py-1 text-xs font-bold uppercase tracking-wider text-brutal-light hover:border-accent-yellow hover:text-accent-yellow md:px-4 md:py-2 md:text-sm"
      style={{ fontFamily: 'var(--font-body)' }}
    >
      {t('translateButton.label')}
    </button>
  );
}
