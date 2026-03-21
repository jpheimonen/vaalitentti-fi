'use client';

import Link from 'next/link';
import type { Candidate } from '@vaalitentti/shared/types';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { CandidatePhoto } from './CandidatePhoto';

// Ensure i18n is initialized
initI18n();

/**
 * Props for the CandidateCard component.
 * Extends the base Candidate type with display-specific fields.
 */
export interface CandidateCardProps {
  /** The candidate data. */
  candidate: Candidate;
  /** Display name of the candidate's party. */
  partyName: string;
  /** Display name of the candidate's constituency. */
  constituencyName: string;
  /** Whether a roast exists for this candidate. */
  hasRoast: boolean;
  /** Whether a finalized tentti transcript exists. */
  hasTranscript: boolean;
}

/**
 * Candidate card — displays a candidate summary in lists.
 *
 * Brutalist design: sharp edges, thick borders, bold name.
 * Used on front page, constituency pages, party pages, search results.
 */
export function CandidateCard({
  candidate,
  partyName,
  constituencyName,
  hasRoast,
  hasTranscript,
}: CandidateCardProps) {
  const fullName = `${candidate.firstName} ${candidate.lastName}`;

  return (
    <Link
      href={`/candidates/${candidate.slug}`}
      className="group block border-b-0 hover:border-b-0"
    >
      <article
        className="brutal-card flex gap-4 transition-none group-hover:border-accent-yellow md:gap-6"
        data-testid={`candidate-card-${candidate.slug}`}
      >
        {/* Photo */}
        <div className="w-20 flex-shrink-0 md:w-28">
          <CandidatePhoto photoUrl={candidate.photoUrl} name={fullName} />
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Name */}
          <h3
            className="mb-1 truncate text-xl text-brutal-pure-white md:text-2xl"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {fullName}
          </h3>

          {/* Party + Constituency */}
          <p
            className="mb-3 text-xs text-brutal-muted md:text-sm"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {partyName} · {constituencyName}
          </p>

          {/* Status badges */}
          <div className="flex flex-wrap gap-2">
            {hasRoast ? (
              <span className="brutal-badge brutal-badge-red">
                {t('candidateCard.badges.roasted')}
              </span>
            ) : (
              <span className="brutal-badge brutal-badge-muted">
                {t('candidateCard.badges.awaitingRoast')}
              </span>
            )}
            {hasTranscript ? (
              <span className="brutal-badge brutal-badge-blue">
                {t('candidateCard.badges.tenttiDone')}
              </span>
            ) : (
              <span className="brutal-badge brutal-badge-muted">
                {t('candidateCard.badges.noTentti')}
              </span>
            )}
            {candidate.incumbent && (
              <span className="brutal-badge brutal-badge-yellow">{t('common.meta.incumbent')}</span>
            )}
          </div>
        </div>
      </article>
    </Link>
  );
}
