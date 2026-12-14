import { createId } from "@paralleldrive/cuid2";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { count } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { createLogger } from "@/lib/logger";
import type { Category } from "@/services/category.service";
import { Categories } from "@/db/schema";

const logger = createLogger("SeedCategory");

type CategorySeed = Pick<Category, "id" | "name" | "type" | "color"> & {
  icon: IoniconsIconName;
};

export const defaultCategories: CategorySeed[] = [
  {
    id: createId(),
    name: "Food & Drinks",
    type: "expense",
    icon: "fast-food-outline",
    color: "#EF4444",
  },
  {
    id: createId(),
    name: "Transportation",
    type: "expense",
    icon: "car-outline",
    color: "#3B82F6",
  },
  {
    id: createId(),
    name: "Entertainment",
    type: "expense",
    icon: "game-controller-outline",
    color: "#10B981",
  },
  {
    id: createId(),
    name: "Bills & Utilities",
    type: "expense",
    icon: "card-outline",
    color: "#F59E0B",
  },
  {
    id: createId(),
    name: "Shopping",
    type: "expense",
    icon: "cart-outline",
    color: "#8B5CF6",
  },
  {
    id: createId(),
    name: "Salary & Commissions",
    type: "income",
    icon: "briefcase-outline",
    color: "#22C55E",
  },
  {
    id: createId(),
    name: "Investment",
    type: "income",
    icon: "trending-up-outline",
    color: "#EC4899",
  },
  {
    id: createId(),
    name: "Others",
    type: "income",
    icon: "add-outline",
    color: "#6B7280",
  },
];

export const seedCategories = async (db: ExpoSQLiteDatabase) => {
  const categoryCheck = db.select({ value: count() }).from(Categories).all();
  const hasCategories = categoryCheck[0]?.value > 0;

  if (!hasCategories) {
    logger.info("Seeding default categories...");
    await db.insert(Categories).values(defaultCategories);
  }
};
