/**
 * Tests for the front page ranking algorithm.
 *
 * Verifies that candidates are correctly ranked based on:
 * - Roast existence (required for inclusion)
 * - Spiciness score
 * - Transcript existence
 * - Transcript recency
 */

import { describe, it, expect } from 'vitest';
import {
  rankCandidatesForFrontPage,
  type RankingCandidate,
  type RankingRoast,
  type RankingTranscript,
} from '../ranking';

// ─── Test Helpers ────────────────────────────────────────────────────────────

function makeCandidate(slug: string): RankingCandidate {
  return { slug, firstName: slug.split('-')[0] ?? slug, lastName: slug.split('-')[1] ?? slug };
}

function makeRoast(candidateSlug: string, spiciness?: number): RankingRoast {
  return {
    candidateSlug,
    spiciness,
    generatedAt: '2026-01-01T00:00:00Z',
  };
}

function makeTranscript(candidateSlug: string, finalizedAt: string | null): RankingTranscript {
  return {
    candidateSlug,
    metadata: { finalizedAt },
  };
}

/** A fixed reference date for all tests. */
const NOW = new Date('2026-03-15T12:00:00Z');

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('rankCandidatesForFrontPage', () => {
  it('excludes candidates without roasts', () => {
    const candidates = [makeCandidate('alice-a'), makeCandidate('bob-b')];
    const roasts = new Map<string, RankingRoast>();
    // Only bob has a roast
    roasts.set('bob-b', makeRoast('bob-b'));
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result).toHaveLength(1);
    expect(result[0]!.slug).toBe('bob-b');
  });

  it('returns empty array when no candidates have roasts', () => {
    const candidates = [makeCandidate('alice-a'), makeCandidate('bob-b')];
    const roasts = new Map<string, RankingRoast>();
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result).toHaveLength(0);
  });

  it('ranks candidates with higher spiciness above lower', () => {
    const candidates = [makeCandidate('low-spice'), makeCandidate('high-spice')];
    const roasts = new Map<string, RankingRoast>([
      ['low-spice', makeRoast('low-spice', 3)],
      ['high-spice', makeRoast('high-spice', 9)],
    ]);
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result).toHaveLength(2);
    expect(result[0]!.slug).toBe('high-spice');
    expect(result[1]!.slug).toBe('low-spice');
    expect(result[0]!.score).toBeGreaterThan(result[1]!.score);
  });

  it('gives strong boost to candidates with transcripts', () => {
    const candidates = [makeCandidate('no-transcript'), makeCandidate('has-transcript')];
    const roasts = new Map<string, RankingRoast>([
      ['no-transcript', makeRoast('no-transcript', 10)],
      ['has-transcript', makeRoast('has-transcript', 1)],
    ]);
    const transcripts = new Map<string, RankingTranscript>([
      ['has-transcript', makeTranscript('has-transcript', '2026-01-01T00:00:00Z')],
    ]);

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    // has-transcript should rank higher despite lower spiciness
    // because transcript boost (50) + roast baseline (10) + spiciness (5) > just high spiciness (60)
    expect(result[0]!.slug).toBe('has-transcript');
    expect(result[1]!.slug).toBe('no-transcript');
  });

  it('gives recency boost to recently finalized transcripts', () => {
    const candidates = [makeCandidate('old-transcript'), makeCandidate('recent-transcript')];
    const roasts = new Map<string, RankingRoast>([
      ['old-transcript', makeRoast('old-transcript')],
      ['recent-transcript', makeRoast('recent-transcript')],
    ]);
    const transcripts = new Map<string, RankingTranscript>([
      // Finalized 80 days ago (within 90-day window but old)
      ['old-transcript', makeTranscript('old-transcript', '2025-12-25T00:00:00Z')],
      // Finalized 1 day ago (very recent)
      ['recent-transcript', makeTranscript('recent-transcript', '2026-03-14T12:00:00Z')],
    ]);

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result[0]!.slug).toBe('recent-transcript');
    expect(result[0]!.score).toBeGreaterThan(result[1]!.score);
  });

  it('no recency boost for transcripts older than decay window', () => {
    const candidates = [makeCandidate('very-old'), makeCandidate('just-old')];
    const roasts = new Map<string, RankingRoast>([
      ['very-old', makeRoast('very-old')],
      ['just-old', makeRoast('just-old')],
    ]);
    const transcripts = new Map<string, RankingTranscript>([
      // 100 days ago - beyond the 90-day window
      ['very-old', makeTranscript('very-old', '2025-12-05T00:00:00Z')],
      // 89 days ago - just inside the window
      ['just-old', makeTranscript('just-old', '2025-12-16T12:00:00Z')],
    ]);

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    // just-old should have a small recency boost, very-old should have zero
    expect(result[0]!.slug).toBe('just-old');
    expect(result[0]!.score).toBeGreaterThan(result[1]!.score);
  });

  it('limits results to maxResults', () => {
    const candidates = Array.from({ length: 20 }, (_, i) =>
      makeCandidate(`candidate-${String(i).padStart(2, '0')}`),
    );
    const roasts = new Map<string, RankingRoast>(
      candidates.map((c) => [c.slug, makeRoast(c.slug, Math.random() * 10)]),
    );
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      maxResults: 5,
      referenceDate: NOW,
    });

    expect(result).toHaveLength(5);
  });

  it('uses default limit of 12 when maxResults not specified', () => {
    const candidates = Array.from({ length: 20 }, (_, i) =>
      makeCandidate(`candidate-${String(i).padStart(2, '0')}`),
    );
    const roasts = new Map<string, RankingRoast>(
      candidates.map((c) => [c.slug, makeRoast(c.slug)]),
    );
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result).toHaveLength(12);
  });

  it('handles empty input gracefully', () => {
    const result = rankCandidatesForFrontPage(
      [],
      new Map(),
      new Map(),
      { referenceDate: NOW },
    );
    expect(result).toHaveLength(0);
  });

  it('handles candidate with roast but no spiciness', () => {
    const candidates = [makeCandidate('plain-roast')];
    const roasts = new Map<string, RankingRoast>([
      ['plain-roast', makeRoast('plain-roast')], // no spiciness
    ]);
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result).toHaveLength(1);
    // Should have baseline score of 10 (SCORE_HAS_ROAST)
    expect(result[0]!.score).toBe(10);
  });

  it('handles transcript with null finalizedAt (no recency boost)', () => {
    const candidates = [makeCandidate('null-finalized')];
    const roasts = new Map<string, RankingRoast>([
      ['null-finalized', makeRoast('null-finalized')],
    ]);
    const transcripts = new Map<string, RankingTranscript>([
      ['null-finalized', makeTranscript('null-finalized', null)],
    ]);

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    expect(result).toHaveLength(1);
    // Should have baseline (10) + transcript boost (50) = 60, no recency
    expect(result[0]!.score).toBe(60);
  });

  it('stable sort by slug when scores are equal', () => {
    const candidates = [
      makeCandidate('zebra-z'),
      makeCandidate('alpha-a'),
      makeCandidate('middle-m'),
    ];
    const roasts = new Map<string, RankingRoast>(
      candidates.map((c) => [c.slug, makeRoast(c.slug)]),
    );
    const transcripts = new Map<string, RankingTranscript>();

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    // All have the same score, so sorted by slug alphabetically
    expect(result.map((r) => r.slug)).toEqual(['alpha-a', 'middle-m', 'zebra-z']);
  });

  it('produces correct ordering for a mixed input scenario', () => {
    const candidates = [
      makeCandidate('spicy-no-transcript'),     // Roast with spiciness=8, no transcript
      makeCandidate('recent-transcript-spicy'),  // Roast with spiciness=5, recent transcript
      makeCandidate('old-transcript'),            // Roast with no spiciness, old transcript
      makeCandidate('no-roast'),                  // No roast at all
      makeCandidate('plain-roast'),               // Roast with no spiciness, no transcript
    ];

    const roasts = new Map<string, RankingRoast>([
      ['spicy-no-transcript', makeRoast('spicy-no-transcript', 8)],
      ['recent-transcript-spicy', makeRoast('recent-transcript-spicy', 5)],
      ['old-transcript', makeRoast('old-transcript')],
      ['plain-roast', makeRoast('plain-roast')],
    ]);

    const transcripts = new Map<string, RankingTranscript>([
      // Finalized yesterday
      ['recent-transcript-spicy', makeTranscript('recent-transcript-spicy', '2026-03-14T12:00:00Z')],
      // Finalized 100 days ago (beyond recency window)
      ['old-transcript', makeTranscript('old-transcript', '2025-12-05T00:00:00Z')],
    ]);

    const result = rankCandidatesForFrontPage(candidates, roasts, transcripts, {
      referenceDate: NOW,
    });

    // Expected ordering:
    // 1. recent-transcript-spicy: 10 (baseline) + 25 (spiciness 5*5) + 50 (transcript) + ~30 (recency) = ~115
    // 2. old-transcript: 10 (baseline) + 50 (transcript) + 0 (old recency) = 60
    // 3. spicy-no-transcript: 10 (baseline) + 40 (spiciness 8*5) = 50
    // 4. plain-roast: 10 (baseline) = 10
    // no-roast is excluded

    expect(result).toHaveLength(4);
    expect(result[0]!.slug).toBe('recent-transcript-spicy');
    expect(result[1]!.slug).toBe('old-transcript');
    expect(result[2]!.slug).toBe('spicy-no-transcript');
    expect(result[3]!.slug).toBe('plain-roast');
  });
});
