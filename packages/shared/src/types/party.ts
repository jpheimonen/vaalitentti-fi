/**
 * Political party types.
 */

/** A political party. */
export interface Party {
  /** Full official name of the party. */
  name: string;

  /** Standard abbreviation (e.g. "SDP", "KOK", "VIHR"). */
  abbreviation: string;

  /** URL-friendly identifier derived from the party name. */
  slug: string;

  /** Additional party-level metadata (e.g. founded year, ideology, seats). */
  metadata?: Record<string, unknown>;
}
