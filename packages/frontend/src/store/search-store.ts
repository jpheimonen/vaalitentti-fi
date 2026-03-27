/**
 * Zustand store for search state management.
 *
 * Manages the search query, filters, and filtered results.
 * Results are computed eagerly on every state change (no debounce for mock-data scale,
 * but the architecture supports adding debounce later).
 */

import { create } from 'zustand';
import type { SearchIndexEntry } from '../lib/search-utils';
import { filterCandidates } from '../lib/search-utils';

export interface SearchState {
  /** The current text search query. */
  query: string;
  /** Currently selected party filter slugs. */
  partyFilter: string[];
  /** Currently selected constituency filter slug (empty = no filter). */
  constituencyFilter: string;
  /** The full search index (loaded once). */
  index: SearchIndexEntry[];
  /** Filtered results matching the current query and filters. */
  results: SearchIndexEntry[];

  /** Set the search query and recompute results. */
  setQuery: (query: string) => void;
  /** Set the party filter and recompute results. */
  setPartyFilter: (partySlugs: string[]) => void;
  /** Toggle a single party in the filter. */
  togglePartyFilter: (partySlug: string) => void;
  /** Set the constituency filter and recompute results. */
  setConstituencyFilter: (constituencySlug: string) => void;
  /** Initialize the store with the search index. */
  setIndex: (index: SearchIndexEntry[]) => void;
  /** Clear all filters and query. */
  clearFilters: () => void;
}

function computeResults(state: {
  index: SearchIndexEntry[];
  query: string;
  partyFilter: string[];
  constituencyFilter: string;
}): SearchIndexEntry[] {
  return filterCandidates(state.index, {
    query: state.query,
    partyFilter: state.partyFilter,
    constituencyFilter: state.constituencyFilter,
  });
}

export const useSearchStore = create<SearchState>((set) => ({
  query: '',
  partyFilter: [],
  constituencyFilter: '',
  index: [],
  results: [],

  setQuery: (query) =>
    set((state) => {
      const newState = { ...state, query };
      return { query, results: computeResults(newState) };
    }),

  setPartyFilter: (partyFilter) =>
    set((state) => {
      const newState = { ...state, partyFilter };
      return { partyFilter, results: computeResults(newState) };
    }),

  togglePartyFilter: (partySlug) =>
    set((state) => {
      const partyFilter = state.partyFilter.includes(partySlug)
        ? state.partyFilter.filter((s) => s !== partySlug)
        : [...state.partyFilter, partySlug];
      const newState = { ...state, partyFilter };
      return { partyFilter, results: computeResults(newState) };
    }),

  setConstituencyFilter: (constituencyFilter) =>
    set((state) => {
      const newState = { ...state, constituencyFilter };
      return { constituencyFilter, results: computeResults(newState) };
    }),

  setIndex: (index) =>
    set((state) => {
      const newState = { ...state, index };
      return { index, results: computeResults(newState) };
    }),

  clearFilters: () =>
    set((state) => {
      const newState = { ...state, query: '', partyFilter: [], constituencyFilter: '' };
      return {
        query: '',
        partyFilter: [],
        constituencyFilter: '',
        results: computeResults(newState),
      };
    }),
}));
