/**
 * Tests for the candidate data access layer.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  makeTestCandidate,
  insertTestCandidate,
} from './test-helpers.js';
import {
  getCandidateBySlug,
  getCandidateById,
  getAllCandidates,
  upsertCandidate,
} from '../dal/candidates.js';
import { candidates } from '../schema.js';

let db: NodePgDatabase;

beforeAll(async () => {
  const conn = await getTestDb();
  db = conn.db;
});

beforeEach(async () => {
  await cleanTestData(db);
});

afterAll(async () => {
  await closeTestDb();
});

describe('getCandidateBySlug', () => {
  it('returns a typed Candidate object when found', async () => {
    await insertTestCandidate(db, {
      slug: 'matti-virtanen',
      firstName: 'Matti',
      lastName: 'Virtanen',
    });

    const result = await getCandidateBySlug(db, 'matti-virtanen');

    expect(result).not.toBeNull();
    expect(result!.slug).toBe('matti-virtanen');
    expect(result!.firstName).toBe('Matti');
    expect(result!.lastName).toBe('Virtanen');
    expect(result!.partySlug).toBe('sdp');
    expect(result!.constituencySlug).toBe('helsinki');
    expect(result!.incumbent).toBe(false);
    expect(result!.vaalikoneAnswers).toHaveLength(1);
    expect(result!.vaalikoneAnswers[0].questionText).toBe('Should taxes be raised?');
  });

  it('returns null when candidate not found', async () => {
    const result = await getCandidateBySlug(db, 'nonexistent');
    expect(result).toBeNull();
  });

  it('returns domain-typed Candidate without database internals', async () => {
    await insertTestCandidate(db, { slug: 'type-test' });

    const result = await getCandidateBySlug(db, 'type-test');

    expect(result).not.toBeNull();
    // Domain type should NOT have these database fields
    expect(result).not.toHaveProperty('id');
    expect(result).not.toHaveProperty('createdAt');
    expect(result).not.toHaveProperty('updatedAt');
    // But should have all domain fields
    expect(result).toHaveProperty('firstName');
    expect(result).toHaveProperty('lastName');
    expect(result).toHaveProperty('slug');
    expect(result).toHaveProperty('partySlug');
    expect(result).toHaveProperty('constituencySlug');
    expect(result).toHaveProperty('incumbent');
    expect(result).toHaveProperty('vaalikoneAnswers');
  });

  it('omits optional fields that are null in the database', async () => {
    await insertTestCandidate(db, { slug: 'minimal' });

    const result = await getCandidateBySlug(db, 'minimal');

    expect(result).not.toBeNull();
    expect(result).not.toHaveProperty('photoUrl');
    expect(result).not.toHaveProperty('campaignWebsite');
    expect(result).not.toHaveProperty('politicalHistory');
    expect(result).not.toHaveProperty('committeeMemberships');
    expect(result).not.toHaveProperty('votingRecord');
    expect(result).not.toHaveProperty('socialLinks');
  });

  it('includes optional fields when they have values', async () => {
    await insertTestCandidate(db, {
      slug: 'full-data',
      photoUrl: 'https://example.com/photo.jpg',
      campaignWebsite: 'https://example.com',
      politicalHistory: 'Long political career',
      committeeMemberships: ['Finance', 'Defense'],
      votingRecord: 'Voted on many things',
      socialLinks: { twitter: 'https://twitter.com/test' },
    });

    const result = await getCandidateBySlug(db, 'full-data');

    expect(result).not.toBeNull();
    expect(result!.photoUrl).toBe('https://example.com/photo.jpg');
    expect(result!.campaignWebsite).toBe('https://example.com');
    expect(result!.politicalHistory).toBe('Long political career');
    expect(result!.committeeMemberships).toEqual(['Finance', 'Defense']);
    expect(result!.votingRecord).toBe('Voted on many things');
    expect(result!.socialLinks).toEqual({ twitter: 'https://twitter.com/test' });
  });
});

describe('getCandidateById', () => {
  it('returns a candidate by internal UUID', async () => {
    const row = await insertTestCandidate(db, { slug: 'by-id-test' });

    const result = await getCandidateById(db, row.id);

    expect(result).not.toBeNull();
    expect(result!.slug).toBe('by-id-test');
  });

  it('returns null for nonexistent ID', async () => {
    const result = await getCandidateById(db, '00000000-0000-0000-0000-000000000000');
    expect(result).toBeNull();
  });
});

describe('getAllCandidates', () => {
  it('returns all candidates', async () => {
    await insertTestCandidate(db, { slug: 'candidate-1', firstName: 'First' });
    await insertTestCandidate(db, { slug: 'candidate-2', firstName: 'Second' });

    const results = await getAllCandidates(db);

    expect(results).toHaveLength(2);
    const slugs = results.map((c) => c.slug);
    expect(slugs).toContain('candidate-1');
    expect(slugs).toContain('candidate-2');
  });

  it('returns empty array when no candidates exist', async () => {
    const results = await getAllCandidates(db);
    expect(results).toEqual([]);
  });
});

describe('upsertCandidate', () => {
  it('creates a new candidate and returns "created"', async () => {
    const candidate = makeTestCandidate({ slug: 'new-candidate' });

    const action = await upsertCandidate(db, candidate);

    expect(action).toBe('created');

    const result = await getCandidateBySlug(db, 'new-candidate');
    expect(result).not.toBeNull();
    expect(result!.firstName).toBe('Test');
  });

  it('updates an existing candidate and returns "updated"', async () => {
    await insertTestCandidate(db, { slug: 'existing', firstName: 'Original' });

    const updated = makeTestCandidate({ slug: 'existing', firstName: 'Updated' });
    const action = await upsertCandidate(db, updated);

    expect(action).toBe('updated');

    const result = await getCandidateBySlug(db, 'existing');
    expect(result!.firstName).toBe('Updated');
  });

  it('does not create duplicates when run multiple times', async () => {
    const candidate = makeTestCandidate({ slug: 'idempotent' });

    await upsertCandidate(db, candidate);
    await upsertCandidate(db, candidate);
    await upsertCandidate(db, candidate);

    const all = await getAllCandidates(db);
    expect(all.filter((c) => c.slug === 'idempotent')).toHaveLength(1);
  });

  it('enforces unique slug constraint at database level', async () => {
    await insertTestCandidate(db, { slug: 'unique-slug' });

    // Direct insert (bypassing upsert) should fail
    await expect(
      db.insert(candidates).values({
        slug: 'unique-slug',
        firstName: 'Duplicate',
        lastName: 'Entry',
        partySlug: 'kok',
        constituencySlug: 'turku',
        incumbent: false,
        vaalikoneAnswers: [],
      }),
    ).rejects.toThrow();
  });
});
