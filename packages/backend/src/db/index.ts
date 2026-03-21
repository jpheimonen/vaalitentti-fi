/**
 * Database module — public API.
 *
 * Re-exports connection management, schema, data access layer, and migration utilities.
 */

export {
  createDbConnection,
  getDbConfig,
  buildConnectionString,
  type DbConfig,
  type DbConnection,
} from './connection.js';
export { candidates, tenttiSessions, chatMessages } from './schema.js';
export { runMigrations } from './migrate.js';
export { seedCandidates, DEFAULT_CANDIDATES_DIR, type SeedResult } from './seed.js';

// Data access layer
export * from './dal/index.js';
