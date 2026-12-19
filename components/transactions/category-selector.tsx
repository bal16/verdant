import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
import { Text } from "@/components/ui/text";
import type { TransactionType } from "@/hooks/useTransactionForm";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

// The grid picks its column count from the screen width so a fixed `w-20`
// never squeezes long labels like "Transportation" into a mid-word break.
const COLUMN_GAP = 12; // gap-3
const HORIZONTAL_PADDING = 16; // px-4 on the section
const MIN_ITEM_WIDTH = 84;

interface Category {
  id: string;
  name: string;
  icon: string;
  type: string;
  totalTransactions?: number;
}

export interface CategorySelectorProps {
  transactionType: TransactionType;
  categories: Category[];
  selectedCategory: string;
  setSelectedCategory: (id: string) => void;
}

export const CategorySelector = ({
  transactionType,
  categories,
  selectedCategory,
  setSelectedCategory,
}: CategorySelectorProps) => {
  const { t } = useTranslation();
  const primaryForegroundColor = useThemeColor("--primary-foreground");
  const { width } = useWindowDimensions();

  const availableWidth = width - HORIZONTAL_PADDING * 2;
  const columnCount = Math.min(
    5,
    Math.max(3, Math.floor((availableWidth + COLUMN_GAP) / (MIN_ITEM_WIDTH + COLUMN_GAP))),
  );
  const itemWidth = Math.floor((availableWidth - COLUMN_GAP * (columnCount - 1)) / columnCount);

  if (transactionType === "transfer") {
    return null;
  }

  // Frequent categories first so the usual choice is visible without hunting.
  const filteredCategories = categories
    .filter((c) => c.type === transactionType)
    .sort((a, b) => (b.totalTransactions ?? 0) - (a.totalTransactions ?? 0));

  return (
    <View className="px-4 pb-6">
      <Text className="text-sm font-semibold text-muted-foreground mb-3">{t("category")}</Text>

      {filteredCategories.length === 0 && (
        <Text className="py-4 text-sm text-center text-muted-foreground">
          {t("no_categories_found")}
        </Text>
      )}

      <View
        className="flex-row flex-wrap gap-3"
        accessibilityRole="radiogroup"
        accessibilityLabel={t("category")}
      >
        {filteredCategories.map((category) => {
          const isSelected = selectedCategory === category.id;
          return (
            <AnimatedPressable
              key={category.id}
              onPress={() => setSelectedCategory(category.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={category.name}
              className="items-center"
              style={{ width: itemWidth }}
            >
              <View
                className={cn(
                  "size-14 items-center justify-center rounded-2xl border-2",
                  isSelected ? "bg-primary/20 border-primary" : "bg-card border-transparent",
                )}
              >
                <Text className={isSelected ? "text-primary" : "text-muted-foreground"}>
                  <Ionicons
                    name={category.icon as IoniconsIconName}
                    size={28}
                    color="currentColor"
                  />
                </Text>
                {isSelected ? (
                  <View className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-primary items-center justify-center">
                    <Ionicons name="checkmark" size={12} color={primaryForegroundColor} />
                  </View>
                ) : null}
              </View>
              <Text
                className={cn(
                  "text-center text-[11px] leading-[14px] font-semibold h-8 mt-1.5",
                  isSelected ? "text-primary" : "text-muted-foreground",
                )}
                numberOfLines={2}
              >
                {category.name}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );
};
