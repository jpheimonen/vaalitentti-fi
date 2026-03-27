/**
 * Roast types — AI-generated critiques of candidates.
 */

/** A pre-generated AI roast of an individual candidate. */
export interface Roast {
  /** Slug of the candidate this roast targets. */
  candidateSlug: string;

  /** The roast text content. */
  content: string;

  /** ISO 8601 timestamp of when the roast was generated. */
  generatedAt: string;

  /** Identifier of the AI model used for generation. */
  modelId: string;

  /**
   * Optional feature/spiciness score for front-page ranking.
   * Higher values indicate more notable or entertaining roasts.
   */
  spiciness?: number;
}
