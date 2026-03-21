/**
 * Database connection management.
 *
 * Creates and manages the PostgreSQL connection using environment variables.
 * Supports separate test database configuration.
 */

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

const { Pool } = pg;

/** Database configuration derived from environment variables. */
export interface DbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

/**
 * Read database configuration from environment variables.
 *
 * For tests, uses VAALITENTTI_TEST_DB_* variables with fallbacks.
 * For development/production, uses VAALITENTTI_DB_* variables.
 */
export function getDbConfig(isTest = false): DbConfig {
  const prefix = isTest ? 'VAALITENTTI_TEST_DB' : 'VAALITENTTI_DB';

  return {
    host: process.env[`${prefix}_HOST`] || 'localhost',
    port: parseInt(process.env[`${prefix}_PORT`] || '5432', 10),
    database: process.env[`${prefix}_NAME`] || (isTest ? 'vaalitentti_test' : 'vaalitentti'),
    user: process.env[`${prefix}_USER`] || 'postgres',
    password: process.env[`${prefix}_PASSWORD`] || 'postgres',
  };
}

/**
 * Build a PostgreSQL connection string from config.
 */
export function buildConnectionString(config: DbConfig): string {
  return `postgresql://${config.user}:${config.password}@${config.host}:${config.port}/${config.database}`;
}

/** Managed database connection with clean shutdown. */
export interface DbConnection {
  /** The Drizzle ORM database instance. */
  db: NodePgDatabase;
  /** The underlying pg Pool (for shutdown). */
  pool: pg.Pool;
  /** Gracefully close the connection pool. */
  close: () => Promise<void>;
}

/**
 * Create a database connection.
 *
 * @param configOrTest - Either a DbConfig object or a boolean indicating test mode.
 * @returns A managed database connection with a close method.
 */
export function createDbConnection(configOrTest?: DbConfig | boolean): DbConnection {
  const config =
    typeof configOrTest === 'boolean'
      ? getDbConfig(configOrTest)
      : configOrTest || getDbConfig();

  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
  });

  const db = drizzle({ client: pool });

  return {
    db,
    pool,
    close: async () => {
      await pool.end();
    },
  };
}
