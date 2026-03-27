'use client';

import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * Empty state: candidate has not completed their tentti yet.
 * On-brand messaging — even the absence of content is confrontational.
 */
export function EmptyStateNoTentti() {
  return (
    <div
      className="border-[3px] border-dashed border-brutal-gray bg-brutal-darker p-8 text-center md:p-12"
      data-testid="empty-state-no-tentti"
    >
      <div className="mb-4 text-4xl md:text-5xl">💬</div>
      <h3
        className="mb-3 text-xl text-brutal-pure-white md:text-2xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {t('emptyState.noTentti.title')}
      </h3>
      <p
        className="text-sm text-brutal-muted md:text-base"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('candidatePage.transcript.noTranscript')}
      </p>
      <p
        className="mt-2 text-xs uppercase tracking-wider text-accent-blue"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {t('emptyState.noTentti.subtitle')}
      </p>
    </div>
  );
}
