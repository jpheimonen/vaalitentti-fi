import { describe, it, expect } from 'vitest';
import { filterCandidates } from '../search-utils';
import type { SearchIndexEntry } from '../search-index';

// ─── Test Data ──────────────────────────────────────────────────────────────

function makeEntry(overrides: Partial<SearchIndexEntry>): SearchIndexEntry {
  const firstName = overrides.firstName ?? 'Test';
  const lastName = overrides.lastName ?? 'User';
  return {
    slug: overrides.slug ?? 'test-user',
    firstName,
    lastName,
    partyName: overrides.partyName ?? 'Test Party',
    partyAbbreviation: overrides.partyAbbreviation ?? 'TP',
    partySlug: overrides.partySlug ?? 'tp',
    constituencyName: overrides.constituencyName ?? 'Test District',
    constituencySlug: overrides.constituencySlug ?? 'test-district',
    hasRoast: overrides.hasRoast ?? false,
    hasTranscript: overrides.hasTranscript ?? false,
    incumbent: overrides.incumbent ?? false,
    photoUrl: overrides.photoUrl,
    searchText: overrides.searchText ?? `${firstName} ${lastName}`.toLowerCase(),
  };
}

const entries: SearchIndexEntry[] = [
  makeEntry({
    slug: 'sanna-marin',
    firstName: 'Sanna',
    lastName: 'Marin',
    partyName: 'Social Democratic Party',
    partyAbbreviation: 'SDP',
    partySlug: 'sdp',
    constituencyName: 'Pirkanmaa',
    constituencySlug: 'pirkanmaa',
    hasRoast: true,
    hasTranscript: true,
    incumbent: true,
    searchText: 'sanna marin',
  }),
  makeEntry({
    slug: 'petteri-orpo',
    firstName: 'Petteri',
    lastName: 'Orpo',
    partyName: 'National Coalition Party',
    partyAbbreviation: 'KOK',
    partySlug: 'kok',
    constituencyName: 'Varsinais-Suomi',
    constituencySlug: 'varsinais-suomi',
    hasRoast: true,
    hasTranscript: false,
    incumbent: true,
    searchText: 'petteri orpo',
  }),
  makeEntry({
    slug: 'riikka-purra',
    firstName: 'Riikka',
    lastName: 'Purra',
    partyName: 'Finns Party',
    partyAbbreviation: 'PS',
    partySlug: 'ps',
    constituencyName: 'Helsinki',
    constituencySlug: 'helsinki',
    hasRoast: false,
    hasTranscript: false,
    incumbent: true,
    searchText: 'riikka purra',
  }),
  makeEntry({
    slug: 'maria-ohisalo',
    firstName: 'Maria',
    lastName: 'Ohisalo',
    partyName: 'Green League',
    partyAbbreviation: 'VIHR',
    partySlug: 'vihr',
    constituencyName: 'Helsinki',
    constituencySlug: 'helsinki',
    hasRoast: true,
    hasTranscript: false,
    incumbent: false,
    searchText: 'maria ohisalo',
  }),
  makeEntry({
    slug: 'li-andersson',
    firstName: 'Li',
    lastName: 'Andersson',
    partyName: 'Left Alliance',
    partyAbbreviation: 'VAS',
    partySlug: 'vas',
    constituencyName: 'Varsinais-Suomi',
    constituencySlug: 'varsinais-suomi',
    hasRoast: true,
    hasTranscript: true,
    incumbent: true,
    searchText: 'li andersson',
  }),
];

// ─── filterCandidates Tests ─────────────────────────────────────────────────

describe('filterCandidates', () => {
  it('returns all entries when no filters are active', () => {
    const result = filterCandidates(entries, {
      query: '',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(5);
  });

  it('matches full name (case-insensitive)', () => {
    const result = filterCandidates(entries, {
      query: 'Sanna Marin',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('sanna-marin');
  });

  it('matches partial first name', () => {
    const result = filterCandidates(entries, {
      query: 'san',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('sanna-marin');
  });

  it('matches partial last name', () => {
    const result = filterCandidates(entries, {
      query: 'mar',
      partyFilter: [],
      constituencyFilter: '',
    });
    // "mar" matches "sanna marin" (searchText) and "maria ohisalo" (searchText)
    expect(result).toHaveLength(2);
    const slugs = result.map((r) => r.slug).sort();
    expect(slugs).toEqual(['maria-ohisalo', 'sanna-marin']);
  });

  it('is case-insensitive', () => {
    const result = filterCandidates(entries, {
      query: 'PETTERI',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('petteri-orpo');
  });

  it('handles mixed case input', () => {
    const result = filterCandidates(entries, {
      query: 'pEtTeRi OrPo',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('petteri-orpo');
  });

  it('filters by party', () => {
    const result = filterCandidates(entries, {
      query: '',
      partyFilter: ['sdp'],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('sanna-marin');
  });

  it('filters by multiple parties', () => {
    const result = filterCandidates(entries, {
      query: '',
      partyFilter: ['sdp', 'kok'],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(2);
    const slugs = result.map((r) => r.slug).sort();
    expect(slugs).toEqual(['petteri-orpo', 'sanna-marin']);
  });

  it('filters by constituency', () => {
    const result = filterCandidates(entries, {
      query: '',
      partyFilter: [],
      constituencyFilter: 'helsinki',
    });
    expect(result).toHaveLength(2);
    const slugs = result.map((r) => r.slug).sort();
    expect(slugs).toEqual(['maria-ohisalo', 'riikka-purra']);
  });

  it('combines text query with party filter (AND logic)', () => {
    const result = filterCandidates(entries, {
      query: 'ri',
      partyFilter: ['ps'],
      constituencyFilter: '',
    });
    // "ri" matches "riikka purra" and "maria ohisalo" (ma-ri-a). Party filter ['ps'] narrows to just Purra.
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('riikka-purra');
  });

  it('combines text query with constituency filter (AND logic)', () => {
    const result = filterCandidates(entries, {
      query: 'or',
      partyFilter: [],
      constituencyFilter: 'varsinais-suomi',
    });
    // "or" in "petteri orpo" -> yes. "or" in "li andersson" -> no.
    // In varsinais-suomi: Petteri Orpo and Li Andersson.
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('petteri-orpo');
  });

  it('combines all three filters (AND logic)', () => {
    const result = filterCandidates(entries, {
      query: 'li',
      partyFilter: ['vas'],
      constituencyFilter: 'varsinais-suomi',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('li-andersson');
  });

  it('returns empty array when no candidates match query', () => {
    const result = filterCandidates(entries, {
      query: 'nonexistent candidate xyz',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(0);
  });

  it('returns empty array when filters exclude all candidates', () => {
    const result = filterCandidates(entries, {
      query: 'sanna',
      partyFilter: ['kok'],
      constituencyFilter: '',
    });
    // "sanna" matches Sanna Marin (SDP) but party filter is KOK
    expect(result).toHaveLength(0);
  });

  it('trims whitespace from query', () => {
    const result = filterCandidates(entries, {
      query: '  sanna  ',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('sanna-marin');
  });

  it('handles empty index', () => {
    const result = filterCandidates([], {
      query: 'sanna',
      partyFilter: [],
      constituencyFilter: '',
    });
    expect(result).toHaveLength(0);
  });
});
