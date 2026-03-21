'use client';

import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * Empty state: candidate has not been roasted yet.
 * On-brand messaging — confrontational even when empty.
 */
export function EmptyStateNoRoast() {
  return (
    <div
      className="border-[3px] border-dashed border-brutal-gray bg-brutal-darker p-8 text-center md:p-12"
      data-testid="empty-state-no-roast"
    >
      <div className="mb-4 text-4xl md:text-5xl">🔥</div>
      <h3
        className="mb-3 text-xl text-brutal-pure-white md:text-2xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('emptyState.noRoast.title')}
      </h3>
      <p
        className="text-sm text-brutal-muted md:text-base"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('candidatePage.roast.noRoast')}
      </p>
      <p
        className="mt-2 text-xs uppercase tracking-wider text-accent-red"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('emptyState.noRoast.subtitle')}
      </p>
    </div>
  );
}
