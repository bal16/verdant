import { drizzle } from "drizzle-orm/expo-sqlite";
import { openDatabaseSync } from "expo-sqlite";

export const expoDb = openDatabaseSync("db.db", {
  // enableChangeListener: true
});

// Configure SQLite pragmas synchronously on the singleton connection before Drizzle/migrations run:
// - WAL enables concurrent reads during writes (including Drizzle Studio in dev)
// - busy_timeout prevents instant SQLITE_BUSY ("database is locked") on brief contention
// - foreign_keys enforces ON DELETE CASCADE / RESTRICT constraints
expoDb.execSync("PRAGMA journal_mode = WAL;");
expoDb.execSync("PRAGMA busy_timeout = 5000;");
expoDb.execSync("PRAGMA foreign_keys = ON;");

export const db = drizzle(expoDb);
