'use client';

import Link from 'next/link';
import type { Party } from '@vaalitentti/shared/types';
import { t, initI18n } from '@vaalitentti/shared/i18n';

// Ensure i18n is initialized
initI18n();

/**
 * Props for the PartyCard component.
 */
export interface PartyCardProps {
  /** The party data. */
  party: Party;
  /** Number of candidates in this party. */
  candidateCount: number;
  /** Whether a party-level roast exists. */
  hasPartyRoast: boolean;
}

/**
 * Party card — displays a party summary.
 *
 * Brutalist design: sharp edges, thick borders, party abbreviation prominent.
 * Used on party listing pages and search results.
 */
export function PartyCard({ party, candidateCount, hasPartyRoast }: PartyCardProps) {
  return (
    <Link
      href={`/parties/${party.slug}`}
      className="group block border-b-0 hover:border-b-0"
    >
      <article className="brutal-card transition-none group-hover:border-accent-yellow">
        {/* Abbreviation — large, aggressive */}
        <div className="mb-3 flex items-baseline gap-3">
          <span
            className="text-3xl text-accent-yellow md:text-4xl"
            style={{ fontFamily: 'var(--font-heading)', fontWeight: 900 }}
          >
            {party.abbreviation}
          </span>
          {hasPartyRoast && (
            <span className="brutal-badge brutal-badge-red">
              {t('candidateCard.badges.roasted')}
            </span>
          )}
        </div>

        {/* Full name */}
        <h3
          className="mb-2 text-lg text-brutal-pure-white md:text-xl"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          {party.name}
        </h3>

        {/* Candidate count */}
        <p
          className="text-xs uppercase tracking-wider text-brutal-muted md:text-sm"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('partyPage.candidateCount', undefined, { count: candidateCount })}
        </p>
      </article>
    </Link>
  );
}
