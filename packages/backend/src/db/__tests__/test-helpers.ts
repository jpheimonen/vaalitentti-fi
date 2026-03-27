/**
 * Database test helpers.
 *
 * Provides utilities for setting up and tearing down a clean test database,
 * and convenience functions for inserting test data.
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import type { Candidate, SupportedLanguage, MessageRole } from '@vaalitentti/shared';
import { createDbConnection, type DbConnection } from '../connection.js';
import { candidates, tenttiSessions, chatMessages } from '../schema.js';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../drizzle');

/** Shared test database connection. */
let testConnection: DbConnection | null = null;

/**
 * Get or create the test database connection.
 * The connection is shared across all tests in a suite.
 */
export async function getTestDb(): Promise<DbConnection> {
  if (!testConnection) {
    testConnection = createDbConnection(true);
    // Run migrations to ensure schema is up to date
    await migrate(testConnection.db, { migrationsFolder: MIGRATIONS_DIR });
  }
  return testConnection;
}

/**
 * Clean all test data from the database.
 * Uses TRUNCATE CASCADE to handle foreign key constraints cleanly.
 */
export async function cleanTestData(db: NodePgDatabase): Promise<void> {
  await db.execute(sql`TRUNCATE TABLE chat_messages, tentti_sessions, candidates CASCADE`);
}

/**
 * Close the test database connection.
 */
export async function closeTestDb(): Promise<void> {
  if (testConnection) {
    await testConnection.close();
    testConnection = null;
  }
}

// ─── Test Data Factories ───────────────────────────────────────────────────────

/** Default test candidate data. */
export function makeTestCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    firstName: 'Test',
    lastName: 'Candidate',
    slug: 'test-candidate',
    partySlug: 'sdp',
    constituencySlug: 'helsinki',
    incumbent: false,
    vaalikoneAnswers: [
      {
        questionText: 'Should taxes be raised?',
        answer: 4,
        justification: 'We need more public services.',
      },
    ],
    ...overrides,
  };
}

/**
 * Insert a test candidate directly into the database.
 * Bypasses the DAL for setting up test preconditions quickly.
 */
export async function insertTestCandidate(
  db: NodePgDatabase,
  overrides: Partial<Candidate> = {},
): Promise<typeof candidates.$inferSelect> {
  const data = makeTestCandidate(overrides);
  const [row] = await db
    .insert(candidates)
    .values({
      slug: data.slug,
      firstName: data.firstName,
      lastName: data.lastName,
      partySlug: data.partySlug,
      constituencySlug: data.constituencySlug,
      incumbent: data.incumbent,
      photoUrl: data.photoUrl ?? null,
      campaignWebsite: data.campaignWebsite ?? null,
      politicalHistory: data.politicalHistory ?? null,
      committeeMemberships: data.committeeMemberships ?? null,
      votingRecord: data.votingRecord ?? null,
      socialLinks: data.socialLinks ?? null,
      vaalikoneAnswers: data.vaalikoneAnswers,
    })
    .returning();
  return row;
}

/**
 * Insert a test tentti session directly into the database.
 */
export async function insertTestSession(
  db: NodePgDatabase,
  candidateSlug: string,
  overrides: {
    state?: string;
    language?: SupportedLanguage;
    finalizedAt?: Date | null;
    finalizationReason?: string | null;
    lastActivityAt?: Date;
    createdAt?: Date;
  } = {},
): Promise<typeof tenttiSessions.$inferSelect> {
  const [row] = await db
    .insert(tenttiSessions)
    .values({
      candidateSlug,
      state: overrides.state ?? 'active',
      language: overrides.language ?? 'en',
      finalizedAt: overrides.finalizedAt ?? null,
      finalizationReason: overrides.finalizationReason ?? null,
      ...(overrides.lastActivityAt && { lastActivityAt: overrides.lastActivityAt }),
      ...(overrides.createdAt && { createdAt: overrides.createdAt }),
    })
    .returning();
  return row;
}

/**
 * Insert a test chat message directly into the database.
 */
export async function insertTestMessage(
  db: NodePgDatabase,
  sessionId: string,
  role: MessageRole,
  content: string,
  timestamp?: Date,
): Promise<typeof chatMessages.$inferSelect> {
  const [row] = await db
    .insert(chatMessages)
    .values({
      sessionId,
      role,
      content,
      ...(timestamp && { timestamp }),
    })
    .returning();
  return row;
}
