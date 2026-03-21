/**
 * Front page candidate ranking algorithm.
 *
 * Ranks candidates for featured display on the front page.
 * This is a separate, testable utility — not embedded in page generation logic.
 *
 * Ranking factors:
 * - Has a finalized tentti transcript (strong boost)
 * - Transcript finalized recently (recency boost, decays over time)
 * - Roast has a spiciness score (score-based boost)
 * - Has a roast at all (baseline inclusion)
 * - Candidates without roasts are excluded from featured content
 */

/** Minimal candidate info needed for ranking. */
export interface RankingCandidate {
  slug: string;
  firstName: string;
  lastName: string;
}

/** Roast data relevant to ranking. */
export interface RankingRoast {
  candidateSlug: string;
  spiciness?: number;
  generatedAt: string;
}

/** Transcript data relevant to ranking. */
export interface RankingTranscript {
  candidateSlug: string;
  metadata: {
    finalizedAt: string | null;
  };
}

/** A ranked candidate with its computed score. */
export interface RankedCandidate {
  slug: string;
  score: number;
}

/** Configuration for the ranking algorithm. */
export interface RankingConfig {
  /** Maximum number of candidates to return. */
  maxResults: number;
  /** Reference date for recency calculations (defaults to now). */
  referenceDate?: Date;
}

const DEFAULT_CONFIG: RankingConfig = {
  maxResults: 12,
};

// Scoring weights
const SCORE_HAS_ROAST = 10;
const SCORE_HAS_TRANSCRIPT = 50;
const SCORE_SPICINESS_MULTIPLIER = 5;
const SCORE_RECENCY_MAX = 30;
/** Number of days after which recency bonus fully decays. */
const RECENCY_DECAY_DAYS = 90;

/**
 * Rank candidates for front page featured display.
 *
 * @param candidates - All candidates.
 * @param roasts - All candidate roasts (keyed by candidateSlug in a map).
 * @param transcripts - All finalized transcripts (keyed by candidateSlug in a map).
 * @param config - Optional ranking configuration.
 * @returns Ordered list of candidate slugs, highest score first.
 */
export function rankCandidatesForFrontPage(
  candidates: RankingCandidate[],
  roasts: Map<string, RankingRoast>,
  transcripts: Map<string, RankingTranscript>,
  config: Partial<RankingConfig> = {},
): RankedCandidate[] {
  const { maxResults, referenceDate } = { ...DEFAULT_CONFIG, ...config };
  const now = referenceDate ?? new Date();

  const scored: RankedCandidate[] = [];

  for (const candidate of candidates) {
    const roast = roasts.get(candidate.slug);

    // Exclude candidates without roasts
    if (!roast) {
      continue;
    }

    let score = 0;

    // Baseline: has a roast
    score += SCORE_HAS_ROAST;

    // Spiciness score boost
    if (roast.spiciness != null && roast.spiciness > 0) {
      score += roast.spiciness * SCORE_SPICINESS_MULTIPLIER;
    }

    // Transcript boosts
    const transcript = transcripts.get(candidate.slug);
    if (transcript) {
      // Strong boost for having a transcript
      score += SCORE_HAS_TRANSCRIPT;

      // Recency boost for recently finalized transcripts
      if (transcript.metadata.finalizedAt) {
        const finalizedDate = new Date(transcript.metadata.finalizedAt);
        if (!isNaN(finalizedDate.getTime())) {
          const daysSinceFinalized =
            (now.getTime() - finalizedDate.getTime()) / (1000 * 60 * 60 * 24);
          if (daysSinceFinalized >= 0 && daysSinceFinalized < RECENCY_DECAY_DAYS) {
            // Linear decay: full bonus at day 0, zero at RECENCY_DECAY_DAYS
            const recencyFactor = 1 - daysSinceFinalized / RECENCY_DECAY_DAYS;
            score += SCORE_RECENCY_MAX * recencyFactor;
          }
        }
      }
    }

    scored.push({ slug: candidate.slug, score });
  }

  // Sort by score descending, then by slug for stability
  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.slug.localeCompare(b.slug);
  });

  // Limit to maxResults
  return scored.slice(0, maxResults);
}
