/**
 * Database seeding mechanism.
 *
 * Reads all candidate YAML files from the content package using the shared
 * batch loader and upserts them into the database. Idempotent — running
 * multiple times updates existing records rather than creating duplicates.
 *
 * Can be run as a standalone command or called programmatically.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { loadAllCandidates } from '@vaalitentti/shared';
import { upsertCandidate } from './dal/candidates.js';
import { createDbConnection } from './connection.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Default path to the content package's candidate data directory.
 */
export const DEFAULT_CANDIDATES_DIR = path.resolve(
  __dirname,
  '../../../content/data/candidates',
);

/** Result of a seeding operation. */
export interface SeedResult {
  created: number;
  updated: number;
  total: number;
  details: Array<{ slug: string; action: 'created' | 'updated' }>;
}

/**
 * Seed the database with candidate data from YAML files.
 *
 * @param db - The Drizzle database instance.
 * @param candidatesDir - Path to the directory containing candidate YAML files.
 *   Defaults to the content package's candidate data directory.
 * @returns A summary of what was created and updated.
 */
export async function seedCandidates(
  db: NodePgDatabase,
  candidatesDir: string = DEFAULT_CANDIDATES_DIR,
): Promise<SeedResult> {
  console.log(`Seeding candidates from: ${candidatesDir}`);

  const candidates = await loadAllCandidates(candidatesDir);
  console.log(`Found ${candidates.length} candidate YAML files.`);

  const result: SeedResult = {
    created: 0,
    updated: 0,
    total: candidates.length,
    details: [],
  };

  for (const candidate of candidates) {
    const action = await upsertCandidate(db, candidate);
    result.details.push({ slug: candidate.slug, action });

    if (action === 'created') {
      result.created++;
      console.log(`  Created: ${candidate.firstName} ${candidate.lastName} (${candidate.slug})`);
    } else {
      result.updated++;
      console.log(`  Updated: ${candidate.firstName} ${candidate.lastName} (${candidate.slug})`);
    }
  }

  console.log(
    `Seeding complete: ${result.created} created, ${result.updated} updated, ${result.total} total.`,
  );

  return result;
}

// Run as standalone script
const isMain =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^file:\/\//, ''));
if (isMain) {
  const isTest = process.argv.includes('--test');
  const conn = createDbConnection(isTest);

  seedCandidates(conn.db)
    .then((result) => {
      console.log(`\nDone: ${result.created} created, ${result.updated} updated.`);
      return conn.close();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seeding failed:', err);
      conn.close().then(() => process.exit(1));
    });
}
