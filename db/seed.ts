import { createLogger } from "@/lib/logger";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { seedBudgets } from "./seeds/budget";
import { seedCategories } from "./seeds/category";
import { seedTransactions } from "./seeds/transaction";
import { seedWallets } from "./seeds/wallet";

const logger = createLogger("Seed");

export async function seedDatabase(db: ExpoSQLiteDatabase) {
  try {
    logger.info("Checking if database seeding is required...");

    await seedWallets(db);

    await seedCategories(db);

    await seedTransactions(db);

    await seedBudgets(db);

    logger.info("Database verification/seeding completed successfully.");
  } catch (error) {
    logger.error("Error during database seeding", { err: error, cause: error });
  }
}
