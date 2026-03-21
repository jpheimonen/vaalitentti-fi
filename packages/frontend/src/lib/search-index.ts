/**
 * Search index types and build-time generation.
 *
 * Defines the SearchIndexEntry type (source of truth for search data shape)
 * and provides the build-time function to generate the search index.
 * The index is generated during static site build and embedded in the
 * search page as props for client-side consumption.
 *
 * search-utils.ts re-exports SearchIndexEntry for client-side consumers.
 */

import type { Candidate, Party, Constituency } from '@vaalitentti/shared/types';

/**
 * A single entry in the search index — one per candidate.
 * This is the canonical type definition, re-exported by search-utils.ts.
 */
export interface SearchIndexEntry {
  /** URL slug for linking to the candidate page. */
  slug: string;
  /** Candidate's first name. */
  firstName: string;
  /** Candidate's last name. */
  lastName: string;
  /** Party display name. */
  partyName: string;
  /** Party abbreviation. */
  partyAbbreviation: string;
  /** Party slug. */
  partySlug: string;
  /** Constituency display name. */
  constituencyName: string;
  /** Constituency slug. */
  constituencySlug: string;
  /** Whether the candidate has a roast. */
  hasRoast: boolean;
  /** Whether the candidate has a finalized transcript. */
  hasTranscript: boolean;
  /** Whether the candidate is an incumbent. */
  incumbent: boolean;
  /** Photo URL (optional). */
  photoUrl?: string;
  /**
   * Pre-lowercased searchable text for fast client-side matching.
   * Contains "firstname lastname" in lowercase.
   */
  searchText: string;
}

/** The complete search index with metadata for the search page. */
export interface SearchIndex {
  /** All candidate entries. */
  entries: SearchIndexEntry[];
  /** All unique parties in the index (for filter dropdowns). */
  parties: { slug: string; name: string; abbreviation: string }[];
  /** All unique constituencies in the index (for filter dropdowns). */
  constituencies: { slug: string; name: string }[];
  /** When the index was generated. */
  generatedAt: string;
}

/**
 * Build the search index from loaded content data.
 *
 * @param candidates - All loaded candidates.
 * @param partyMap - Map of party slug to Party.
 * @param constituencyMap - Map of constituency slug to Constituency.
 * @param roastSlugs - Set of candidate slugs that have roasts.
 * @param transcriptSlugs - Set of candidate slugs that have transcripts.
 * @returns The complete search index ready for serialization.
 */
export function buildSearchIndex(
  candidates: Candidate[],
  partyMap: Map<string, Party>,
  constituencyMap: Map<string, Constituency>,
  roastSlugs: Set<string>,
  transcriptSlugs: Set<string>,
): SearchIndex {
  const entries: SearchIndexEntry[] = candidates.map((candidate) => {
    const party = partyMap.get(candidate.partySlug);
    const constituency = constituencyMap.get(candidate.constituencySlug);

    const partyName = party?.name ?? candidate.partySlug;
    const partyAbbreviation = party?.abbreviation ?? candidate.partySlug.toUpperCase();
    const constituencyName = constituency?.name ?? candidate.constituencySlug;

    // Pre-build lowercase searchable text for fast client-side matching
    const searchText = `${candidate.firstName} ${candidate.lastName}`.toLowerCase();

    return {
      slug: candidate.slug,
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      partyName,
      partyAbbreviation,
      partySlug: candidate.partySlug,
      constituencyName,
      constituencySlug: candidate.constituencySlug,
      hasRoast: roastSlugs.has(candidate.slug),
      hasTranscript: transcriptSlugs.has(candidate.slug),
      incumbent: candidate.incumbent,
      photoUrl: candidate.photoUrl,
      searchText,
    };
  });

  // Sort entries by last name, then first name
  entries.sort((a, b) => {
    const lastCmp = a.lastName.localeCompare(b.lastName, 'fi');
    return lastCmp !== 0 ? lastCmp : a.firstName.localeCompare(b.firstName, 'fi');
  });

  // Extract unique parties for filter options
  const partySlugsUsed = new Set(entries.map((e) => e.partySlug));
  const parties = Array.from(partySlugsUsed)
    .map((slug) => {
      const party = partyMap.get(slug);
      return {
        slug,
        name: party?.name ?? slug,
        abbreviation: party?.abbreviation ?? slug.toUpperCase(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fi'));

  // Extract unique constituencies for filter options
  const constituencySlugsUsed = new Set(entries.map((e) => e.constituencySlug));
  const constituencies = Array.from(constituencySlugsUsed)
    .map((slug) => {
      const constituency = constituencyMap.get(slug);
      return {
        slug,
        name: constituency?.name ?? slug,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fi'));

  return {
    entries,
    parties,
    constituencies,
    generatedAt: new Date().toISOString(),
  };
}
