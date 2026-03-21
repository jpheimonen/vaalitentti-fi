/**
 * Database migration runner.
 *
 * Applies pending Drizzle migrations to the database.
 * Can be run as a standalone command or called programmatically.
 */

import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDbConnection } from './connection.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Path to the migrations directory (relative to the package root). */
const MIGRATIONS_DIR = path.resolve(__dirname, '../../drizzle');

/**
 * Run all pending migrations.
 *
 * @param isTest - If true, connects to the test database.
 */
export async function runMigrations(isTest = false): Promise<void> {
  const conn = createDbConnection(isTest);

  try {
    await migrate(conn.db, { migrationsFolder: MIGRATIONS_DIR });
    console.log('Migrations completed successfully.');
  } finally {
    await conn.close();
  }
}

// Run as standalone script
const isMain =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^file:\/\//, ''));
if (isMain) {
  const isTest = process.argv.includes('--test');
  runMigrations(isTest)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
