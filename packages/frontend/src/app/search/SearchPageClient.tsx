'use client';

/**
 * Client-side search interface.
 *
 * Receives the pre-built search index as props from the server component.
 * Uses Zustand for state management and the search-utils filtering logic.
 * All text sourced from i18n.
 */

import { useEffect } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { CandidateCard } from '@/components/CandidateCard';
import { useSearchStore } from '@/store/search-store';
import type { SearchIndex } from '@/lib/search-index';

// Ensure i18n is initialized
initI18n();

interface SearchPageClientProps {
  searchIndex: SearchIndex;
}

export function SearchPageClient({ searchIndex }: SearchPageClientProps) {
  const {
    query,
    partyFilter,
    constituencyFilter,
    results,
    index,
    setQuery,
    setPartyFilter,
    setConstituencyFilter,
    setIndex,
    clearFilters,
  } = useSearchStore();

  // Initialize the store with the search index on mount
  useEffect(() => {
    setIndex(searchIndex.entries);
  }, [searchIndex.entries, setIndex]);

  const parties = searchIndex.parties;
  const constituencies = searchIndex.constituencies;
  const hasActiveFilters =
    query.length > 0 || partyFilter.length > 0 || constituencyFilter.length > 0;

  // Before the store is initialized (first render), show all entries from props
  // to avoid a flash of "no results" while the useEffect is pending.
  const isStoreInitialized = index.length > 0;
  const displayResults = isStoreInitialized ? results : searchIndex.entries;
  const displayCount = displayResults.length;

  return (
    <div className="brutal-container py-8 md:py-12">
      {/* Page Title */}
      <h1 className="mb-8 text-3xl md:text-5xl" style={{ fontFamily: 'var(--font-heading)' }}>
        {t('search.title')}
      </h1>

      {/* Search Input */}
      <div className="mb-6">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('search.placeholder')}
          className="w-full border-[3px] border-brutal-gray bg-brutal-dark px-4 py-3 text-lg text-brutal-pure-white placeholder-brutal-muted focus:border-accent-yellow focus:outline-none"
          style={{ fontFamily: 'var(--font-body)' }}
          autoFocus
          data-testid="search-input"
        />
      </div>

      {/* Filters */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:gap-6">
        {/* Party Filter */}
        <div className="flex-1">
          <label
            className="mb-2 block text-xs font-bold uppercase tracking-wider text-brutal-muted"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {t('search.filters.party')}
          </label>
          <select
            value={partyFilter.length === 1 ? partyFilter[0] : ''}
            onChange={(e) => {
              const value = e.target.value;
              if (value === '') {
                setPartyFilter([]);
              } else {
                setPartyFilter([value]);
              }
            }}
            className="w-full border-[3px] border-brutal-gray bg-brutal-dark px-4 py-3 text-sm text-brutal-light focus:border-accent-yellow focus:outline-none"
            style={{ fontFamily: 'var(--font-body)' }}
            data-testid="party-filter"
          >
            <option value="">{t('search.filters.allParties')}</option>
            {parties.map((party) => (
              <option key={party.slug} value={party.slug}>
                {party.name} ({party.abbreviation})
              </option>
            ))}
          </select>
        </div>

        {/* Constituency Filter */}
        <div className="flex-1">
          <label
            className="mb-2 block text-xs font-bold uppercase tracking-wider text-brutal-muted"
            style={{ fontFamily: 'var(--font-body)' }}
          >
            {t('search.filters.constituency')}
          </label>
          <select
            value={constituencyFilter}
            onChange={(e) => setConstituencyFilter(e.target.value)}
            className="w-full border-[3px] border-brutal-gray bg-brutal-dark px-4 py-3 text-sm text-brutal-light focus:border-accent-yellow focus:outline-none"
            style={{ fontFamily: 'var(--font-body)' }}
            data-testid="constituency-filter"
          >
            <option value="">{t('search.filters.allConstituencies')}</option>
            {constituencies.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <div className="flex items-end">
            <button
              type="button"
              onClick={clearFilters}
              className="border-[3px] border-brutal-gray bg-brutal-dark px-4 py-3 text-sm font-bold uppercase tracking-wider text-accent-red hover:border-accent-red hover:text-brutal-pure-white"
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {t('common.buttons.close')} ✕
            </button>
          </div>
        )}
      </div>

      {/* Result Count */}
      <div className="mb-6 border-b-[3px] border-brutal-gray pb-4">
        <p
          className="text-sm font-bold uppercase tracking-wider text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {hasActiveFilters
            ? t('search.results.showing', undefined, { count: String(displayCount) })
            : t('search.results.showingAll', undefined, { count: String(displayCount) })}
        </p>
      </div>

      {/* Results */}
      {displayResults.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2" data-testid="search-results">
          {displayResults.map((entry) => (
            <CandidateCard
              key={entry.slug}
              candidate={{
                firstName: entry.firstName,
                lastName: entry.lastName,
                slug: entry.slug,
                partySlug: entry.partySlug,
                constituencySlug: entry.constituencySlug,
                incumbent: entry.incumbent,
                photoUrl: entry.photoUrl,
                vaalikoneAnswers: [],
              }}
              partyName={entry.partyName}
              constituencyName={entry.constituencyName}
              hasRoast={entry.hasRoast}
              hasTranscript={entry.hasTranscript}
            />
          ))}
        </div>
      ) : hasActiveFilters ? (
        <div className="border-[3px] border-brutal-gray bg-brutal-darker p-8 text-center md:p-12">
          <p
            className="mb-2 text-xl font-bold uppercase text-accent-red md:text-2xl"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {t('search.results.noResults')}
          </p>
          <p className="text-sm text-brutal-muted" style={{ fontFamily: 'var(--font-body)' }}>
            {t('search.results.tryDifferent')}
          </p>
        </div>
      ) : null}
    </div>
  );
}
