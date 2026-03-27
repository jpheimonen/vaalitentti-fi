'use client';

import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * Empty state: party has not been roasted yet.
 * On-brand messaging — confrontational even when empty.
 */
export function EmptyStateNoPartyRoast() {
  return (
    <div className="border-[3px] border-dashed border-brutal-gray bg-brutal-darker p-8 text-center md:p-12">
      <div className="mb-4 text-4xl md:text-5xl">🏛️</div>
      <h3
        className="mb-3 text-xl text-brutal-pure-white md:text-2xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('emptyState.noPartyRoast.title')}
      </h3>
      <p
        className="text-sm text-brutal-muted md:text-base"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('partyPage.noPartyRoast')}
      </p>
      <p
        className="mt-2 text-xs uppercase tracking-wider text-accent-yellow"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('emptyState.noPartyRoast.subtitle')}
      </p>
    </div>
  );
}
