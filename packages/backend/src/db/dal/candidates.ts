/**
 * Data access layer — Candidate operations.
 *
 * All functions return domain-typed Candidate objects from @vaalitentti/shared,
 * not raw database rows.
 */

import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Candidate } from '@vaalitentti/shared';
import { candidates } from '../schema.js';

/** The shape of data needed to create or update a candidate. */
export type CandidateInput = Omit<Candidate, never>;

/**
 * Convert a raw database row to a domain-typed Candidate.
 */
function toDomainCandidate(row: typeof candidates.$inferSelect): Candidate {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    slug: row.slug,
    partySlug: row.partySlug,
    constituencySlug: row.constituencySlug,
    incumbent: row.incumbent,
    vaalikoneAnswers: row.vaalikoneAnswers,
    ...(row.photoUrl != null && { photoUrl: row.photoUrl }),
    ...(row.campaignWebsite != null && { campaignWebsite: row.campaignWebsite }),
    ...(row.politicalHistory != null && { politicalHistory: row.politicalHistory }),
    ...(row.committeeMemberships != null && { committeeMemberships: row.committeeMemberships }),
    ...(row.votingRecord != null && { votingRecord: row.votingRecord }),
    ...(row.socialLinks != null && { socialLinks: row.socialLinks }),
  };
}

/**
 * Retrieve a candidate by slug.
 */
export async function getCandidateBySlug(
  db: NodePgDatabase,
  slug: string,
): Promise<Candidate | null> {
  const rows = await db.select().from(candidates).where(eq(candidates.slug, slug)).limit(1);
  return rows.length > 0 ? toDomainCandidate(rows[0]) : null;
}

/**
 * Retrieve a candidate by internal UUID.
 */
export async function getCandidateById(
  db: NodePgDatabase,
  id: string,
): Promise<Candidate | null> {
  const rows = await db.select().from(candidates).where(eq(candidates.id, id)).limit(1);
  return rows.length > 0 ? toDomainCandidate(rows[0]) : null;
}

/**
 * Retrieve all candidates.
 */
export async function getAllCandidates(db: NodePgDatabase): Promise<Candidate[]> {
  const rows = await db.select().from(candidates);
  return rows.map(toDomainCandidate);
}

/**
 * Create or update a candidate (upsert by slug).
 *
 * Returns 'created' or 'updated' to indicate what happened.
 */
export async function upsertCandidate(
  db: NodePgDatabase,
  candidate: CandidateInput,
): Promise<'created' | 'updated'> {
  // Check if candidate already exists
  const existing = await db
    .select({ id: candidates.id })
    .from(candidates)
    .where(eq(candidates.slug, candidate.slug))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(candidates)
      .set({
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        partySlug: candidate.partySlug,
        constituencySlug: candidate.constituencySlug,
        incumbent: candidate.incumbent,
        photoUrl: candidate.photoUrl ?? null,
        campaignWebsite: candidate.campaignWebsite ?? null,
        politicalHistory: candidate.politicalHistory ?? null,
        committeeMemberships: candidate.committeeMemberships ?? null,
        votingRecord: candidate.votingRecord ?? null,
        socialLinks: candidate.socialLinks ?? null,
        vaalikoneAnswers: candidate.vaalikoneAnswers,
        updatedAt: new Date(),
      })
      .where(eq(candidates.slug, candidate.slug));
    return 'updated';
  }

  await db.insert(candidates).values({
    slug: candidate.slug,
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    partySlug: candidate.partySlug,
    constituencySlug: candidate.constituencySlug,
    incumbent: candidate.incumbent,
    photoUrl: candidate.photoUrl ?? null,
    campaignWebsite: candidate.campaignWebsite ?? null,
    politicalHistory: candidate.politicalHistory ?? null,
    committeeMemberships: candidate.committeeMemberships ?? null,
    votingRecord: candidate.votingRecord ?? null,
    socialLinks: candidate.socialLinks ?? null,
    vaalikoneAnswers: candidate.vaalikoneAnswers,
  });
  return 'created';
}
