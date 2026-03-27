/**
 * Candidate types — a political candidate with all metadata.
 */

import type { VaalikoneAnswer } from './vaalikone.js';

/** Social media and online presence links for a candidate. */
export interface SocialLinks {
  /** Mapping from platform name to URL (e.g. "twitter" → "https://…"). */
  [platform: string]: string;
}

/** A political candidate. */
export interface Candidate {
  /** Candidate's first name. */
  firstName: string;

  /** Candidate's last name. */
  lastName: string;

  /** URL-friendly identifier (e.g. "sanna-marin"). */
  slug: string;

  /** URL to the candidate's photo. */
  photoUrl?: string;

  /** Slug of the candidate's party. */
  partySlug: string;

  /** Slug of the candidate's constituency (vaalipiiri). */
  constituencySlug: string;

  /** Whether the candidate is an incumbent member of parliament. */
  incumbent: boolean;

  /** Social media and web presence links. */
  socialLinks?: SocialLinks;

  /** URL to the candidate's campaign website. */
  campaignWebsite?: string;

  /** Freeform description of the candidate's political history. */
  politicalHistory?: string;

  /** Parliamentary or municipal committee memberships. */
  committeeMemberships?: string[];

  /** Summary of the candidate's voting record. */
  votingRecord?: string;

  /** The candidate's vaalikone answers with question context. */
  vaalikoneAnswers: VaalikoneAnswer[];
}
