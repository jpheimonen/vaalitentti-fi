/**
 * Tests for the database seeding mechanism.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
} from './test-helpers.js';
import { seedCandidates } from '../seed.js';
import { getAllCandidates, getCandidateBySlug } from '../dal/candidates.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Path to the real content package candidate data. */
const CONTENT_CANDIDATES_DIR = path.resolve(
  __dirname,
  '../../../../content/data/candidates',
);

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

describe('seedCandidates', () => {
  it('populates the candidates table from YAML files', async () => {
    const result = await seedCandidates(db, CONTENT_CANDIDATES_DIR);

    expect(result.total).toBeGreaterThan(0);
    expect(result.created).toBe(result.total);
    expect(result.updated).toBe(0);

    const allCandidates = await getAllCandidates(db);
    expect(allCandidates.length).toBe(result.total);
  });

  it('updates existing records when run a second time (idempotent)', async () => {
    // First run — all created
    const firstRun = await seedCandidates(db, CONTENT_CANDIDATES_DIR);
    expect(firstRun.created).toBe(firstRun.total);
    expect(firstRun.updated).toBe(0);

    // Second run — all updated
    const secondRun = await seedCandidates(db, CONTENT_CANDIDATES_DIR);
    expect(secondRun.created).toBe(0);
    expect(secondRun.updated).toBe(secondRun.total);

    // Total candidates should remain the same
    const allCandidates = await getAllCandidates(db);
    expect(allCandidates.length).toBe(firstRun.total);
  });

  it('logs creation vs update actions', async () => {
    const consoleSpy = vi.spyOn(console, 'log');

    const result = await seedCandidates(db, CONTENT_CANDIDATES_DIR);

    // Check that creation messages were logged
    const createdLogs = consoleSpy.mock.calls.filter(
      (call) => typeof call[0] === 'string' && call[0].includes('Created:'),
    );
    expect(createdLogs.length).toBe(result.created);

    consoleSpy.mockRestore();

    // Second run: check update messages
    const consoleSpy2 = vi.spyOn(console, 'log');
    const secondResult = await seedCandidates(db, CONTENT_CANDIDATES_DIR);

    const updatedLogs = consoleSpy2.mock.calls.filter(
      (call) => typeof call[0] === 'string' && call[0].includes('Updated:'),
    );
    expect(updatedLogs.length).toBe(secondResult.updated);

    consoleSpy2.mockRestore();
  });

  it('produces domain-typed Candidate objects retrievable by slug', async () => {
    await seedCandidates(db, CONTENT_CANDIDATES_DIR);

    // The content package has matti-virtanen as one of the candidates
    const candidate = await getCandidateBySlug(db, 'matti-virtanen');

    // Should be a properly typed Candidate
    expect(candidate).not.toBeNull();
    expect(candidate!.firstName).toBeDefined();
    expect(candidate!.lastName).toBeDefined();
    expect(candidate!.slug).toBe('matti-virtanen');
    expect(candidate!.partySlug).toBeDefined();
    expect(candidate!.constituencySlug).toBeDefined();
    expect(typeof candidate!.incumbent).toBe('boolean');
    expect(Array.isArray(candidate!.vaalikoneAnswers)).toBe(true);
    expect(candidate!.vaalikoneAnswers.length).toBeGreaterThan(0);
  });

  it('returns details about each candidate action', async () => {
    const result = await seedCandidates(db, CONTENT_CANDIDATES_DIR);

    expect(result.details).toHaveLength(result.total);
    result.details.forEach((detail) => {
      expect(detail.slug).toBeDefined();
      expect(['created', 'updated']).toContain(detail.action);
    });
  });
});
