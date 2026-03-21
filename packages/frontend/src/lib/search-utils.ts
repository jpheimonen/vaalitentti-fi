/**
 * Client-side search matching logic.
 *
 * This module contains the pure, testable search matching function
 * used by the Zustand search store and the search page.
 * It runs in the browser against a pre-built search index.
 */

import type { SearchIndexEntry } from './search-index';

// Re-export so consumers can import from one place
export type { SearchIndexEntry };

/** Filters that can be applied to search results. */
export interface SearchFilters {
  /** Text query to match against candidate name. */
  query: string;
  /** Party slugs to filter by. Empty array means no party filter. */
  partyFilter: string[];
  /** Constituency slug to filter by. Empty string means no filter. */
  constituencyFilter: string;
}

/**
 * Filter search index entries by query and filters.
 *
 * - Text search: case-insensitive partial match against the pre-lowercased searchText
 *   (which contains firstName + lastName)
 * - Party filter: restricts to candidates in one of the selected parties (OR within parties)
 * - Constituency filter: restricts to candidates in the selected constituency
 * - All filters combine with AND logic
 *
 * @param entries - The full search index
 * @param filters - Query and filter criteria
 * @returns Matching entries
 */
export function filterCandidates(
  entries: SearchIndexEntry[],
  filters: SearchFilters,
): SearchIndexEntry[] {
  const { query, partyFilter, constituencyFilter } = filters;
  const normalizedQuery = query.trim().toLowerCase();

  return entries.filter((entry) => {
    // Text query filter — uses pre-lowercased searchText for speed
    if (normalizedQuery) {
      if (!entry.searchText.includes(normalizedQuery)) return false;
    }

    // Party filter (OR within selected parties)
    if (partyFilter.length > 0) {
      if (!partyFilter.includes(entry.partySlug)) return false;
    }

    // Constituency filter
    if (constituencyFilter) {
      if (entry.constituencySlug !== constituencyFilter) return false;
    }

    return true;
  });
}
