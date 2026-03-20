/**
 * Party roast types — aggregated AI critique of a political party.
 */

/** A pre-generated AI roast of a political party. */
export interface PartyRoast {
  /** Slug of the party this roast targets. */
  partySlug: string;

  /** The party roast text content. */
  content: string;

  /** ISO 8601 timestamp of when the roast was generated. */
  generatedAt: string;

  /** Identifier of the AI model used for generation. */
  modelId: string;
}
