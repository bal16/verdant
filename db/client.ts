import { drizzle } from "drizzle-orm/expo-sqlite";
import { openDatabaseSync } from "expo-sqlite";

export const expoDb = openDatabaseSync("db.db", {
  // enableChangeListener: true
});

// expoDb.execSync("PRAGMA journal_mode = WAL;");

export const db = drizzle(expoDb);

// await expoDb.execAsync("PRAGMA foreign_keys = ON;");
