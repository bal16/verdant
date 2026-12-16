import { defineConfig } from 'drizzle-kit';

// Server migrations live under web/drizzle/ (the repo-root drizzle/
// folder holds the mobile SQLite migrations and is never touched
// from here). If DATABASE_URL is unset, credentials fall back
// plainly to the local compose Postgres (spendsense_dev on
// localhost:5432) — so Neon/production runs must set DATABASE_URL
// explicitly, otherwise migrate would target that local default.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ?? 'postgres://spendsense:spendsense@localhost:5432/spendsense_dev'
  }
});
