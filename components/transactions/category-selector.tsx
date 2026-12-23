import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
import { StripFade } from "@/components/transactions/strip-fade";
import { Text } from "@/components/ui/text";
import type { TransactionType } from "@/hooks/useTransactionForm";
import { cn } from "@/lib/utils";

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

  if (transactionType === "transfer") {
    return null;
  }

  // Frequent categories first so the usual choice is visible without hunting.
  const filteredCategories = categories
    .filter((c) => c.type === transactionType)
    .sort((a, b) => (b.totalTransactions ?? 0) - (a.totalTransactions ?? 0));

  return (
    <View className="mt-1">
      <Text className="mb-1.5 text-xs text-muted-foreground">{t("category")}</Text>

      {filteredCategories.length === 0 ? (
        <Text className="py-2 text-sm text-muted-foreground">{t("no_categories_found")}</Text>
      ) : (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-4"
            contentContainerStyle={{ paddingHorizontal: 16, paddingRight: 40, gap: 8 }}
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
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={category.name}
                  className={cn(
                    "h-10 flex-none flex-row items-center gap-1.5 rounded-full border px-3",
                    isSelected ? "border-primary bg-primary/10" : "border-border",
                  )}
                >
                  <Text className={isSelected ? "text-primary" : "text-muted-foreground"}>
                    <Ionicons
                      name={category.icon as IoniconsIconName}
                      size={18}
                      color="currentColor"
                    />
                  </Text>
                  <Text
                    className={cn(
                      "text-sm font-medium",
                      isSelected ? "text-primary" : "text-foreground",
                    )}
                    numberOfLines={1}
                  >
                    {category.name}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>
          <StripFade />
        </View>
      )}
    </View>
  );
};
