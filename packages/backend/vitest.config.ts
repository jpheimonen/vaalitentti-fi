import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    passWithNoTests: true,
    env: {
      VAALITENTTI_TEST_DB_HOST: process.env.VAALITENTTI_TEST_DB_HOST || 'localhost',
      VAALITENTTI_TEST_DB_PORT: process.env.VAALITENTTI_TEST_DB_PORT || '5434',
      VAALITENTTI_TEST_DB_NAME: process.env.VAALITENTTI_TEST_DB_NAME || 'vaalitentti_test',
      VAALITENTTI_TEST_DB_USER: process.env.VAALITENTTI_TEST_DB_USER || 'postgres',
      VAALITENTTI_TEST_DB_PASSWORD: process.env.VAALITENTTI_TEST_DB_PASSWORD || 'postgres',
    },
    // Run test files sequentially since they share a database
    fileParallelism: false,
    // Single thread to avoid DB conflicts
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
    // Longer timeout for DB tests
    testTimeout: 30000,
  },
});
