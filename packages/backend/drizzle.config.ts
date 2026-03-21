import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    host: process.env.VAALITENTTI_DB_HOST || 'localhost',
    port: parseInt(process.env.VAALITENTTI_DB_PORT || '5432', 10),
    database: process.env.VAALITENTTI_DB_NAME || 'vaalitentti',
    user: process.env.VAALITENTTI_DB_USER || 'postgres',
    password: process.env.VAALITENTTI_DB_PASSWORD || 'postgres',
  },
});
