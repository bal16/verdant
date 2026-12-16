import { defineConfig } from 'drizzle-kit';

// Server migrations live under web/drizzle/ (the repo-root drizzle/
// folder holds the mobile SQLite migrations and is never touched
// from here). The credential falls back to the local compose
// Postgres defaults; Neon/production runs always pass DATABASE_URL
// explicitly so a missing env var can never silently target local.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ?? 'postgres://spendsense:spendsense@localhost:5432/spendsense_dev'
  }
});
