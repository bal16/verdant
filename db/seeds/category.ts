import type { ICategory } from "@/services/category.service";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { count } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { Categories } from "../schema";

type CategorySeed = Pick<ICategory, "id" | "name" | "type" | "color"> & {
  icon: IoniconsIconName;
};

export const defaultCategories: CategorySeed[] = [
  {
    id: "1",
    name: "Makanan & Minuman",
    type: "expense",
    icon: "fast-food-outline", // Nama icon (e.g., Lucide / FontAwesome)
    color: "#EF4444", // Tailwind Red 500
  },
  {
    id: "2",
    name: "Transportasi",
    type: "expense",
    icon: "car-outline",
    color: "#3B82F6", // Tailwind Blue 500
  },
  {
    id: "3",
    name: "Hiburan & Gaming",
    type: "expense",
    icon: "game-controller-outline",
    color: "#10B981", // Tailwind Emerald 500
  },
  {
    id: "4",
    name: "Tagihan & Pulsa",
    type: "expense",
    icon: "card-outline",
    color: "#F59E0B", // Tailwind Amber 500
  },
  {
    id: "5",
    name: "Belanja Harian",
    type: "expense",
    icon: "cart-outline",
    color: "#8B5CF6", // Tailwind Violet 500
  },

  {
    id: "6",
    name: "Gaji & Komisi",
    type: "income",
    icon: "briefcase-outline",
    color: "#22C55E", // Tailwind Green 500
  },
  {
    id: "7",
    name: "Investasi",
    type: "income",
    icon: "trending-up-outline",
    color: "#EC4899", // Tailwind Pink 500
  },
  {
    id: "8",
    name: "Lain-lain",
    type: "income",
    icon: "add-outline",
    color: "#6B7280", // Tailwind Gray 500
  },
];

export const seedCategories = async (db: ExpoSQLiteDatabase) => {
  const categoryCheck = db.select({ value: count() }).from(Categories).all();
  const hasCategories = categoryCheck[0]?.value > 0;

  if (!hasCategories) {
    console.log("Seeding default categories...");
    await db.insert(Categories).values(defaultCategories);
  }
};
