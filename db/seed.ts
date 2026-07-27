import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { seedBudgets } from "./seeds/budget";
import { seedCategories } from "./seeds/category";
import { seedTransactions } from "./seeds/transaction";
import { seedWallets } from "./seeds/wallet";

export async function seedDatabase(db: ExpoSQLiteDatabase) {
  try {
    console.log("Checking if database seeding is required...");

    await seedWallets(db);

    await seedCategories(db);

    await seedTransactions(db);

    await seedBudgets(db);

    console.log("Database verification/seeding completed successfully.");
  } catch (error) {
    console.error("Error during database seeding:", error);
  }
}
