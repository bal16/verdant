import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Text } from "@/components/ui/text";
import type { TransactionType } from "@/hooks/useTransactionForm";
import { cn } from "@/lib/utils";

interface Category {
  id: string;
  name: string;
  icon: string;
  type: string;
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

  const filteredCategories = categories.filter((c) => c.type === transactionType);
  const initialCategories = filteredCategories.slice(0, 4);
  const collapsibleCategories = filteredCategories.slice(4);

  return (
    <View className="px-4 pb-6">
      <Collapsible>
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-sm font-semibold text-muted-foreground">{t("category")}</Text>
          {collapsibleCategories.length > 0 && (
            <CollapsibleTrigger>
              <Text className="font-semibold text-primary">{t("more")}</Text>
            </CollapsibleTrigger>
          )}
        </View>

        {filteredCategories.length === 0 && (
          <Text className="py-4 text-sm text-center text-muted-foreground">
            {t("no_categories_found")}
          </Text>
        )}

        <View className="flex-row flex-wrap justify-center gap-4">
          {initialCategories.map((category) => (
            <Pressable
              key={category.id}
              onPress={() => setSelectedCategory(category.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedCategory === category.id }}
              accessibilityLabel={category.name}
              className="items-center w-20 space-y-2"
            >
              <View
                className={`size-14 items-center justify-center rounded-2xl border-2 ${
                  selectedCategory === category.id
                    ? "bg-primary/20 border-primary"
                    : "bg-card border-transparent"
                }`}
              >
                <Text
                  className={
                    selectedCategory === category.id ? "text-primary" : "text-muted-foreground"
                  }
                >
                  <Ionicons
                    name={category.icon as IoniconsIconName}
                    size={28}
                    color="currentColor"
                  />
                </Text>
              </View>
              <Text
                className={cn(
                  "text-center",
                  `text-xs font-semibold ${
                    selectedCategory === category.id ? "text-primary" : "text-muted-foreground"
                  }`,
                )}
              >
                {category.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <CollapsibleContent>
          <View className="flex-row flex-wrap justify-center gap-4 mt-4">
            {collapsibleCategories.map((category) => (
              <Pressable
                key={category.id}
                onPress={() => setSelectedCategory(category.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: selectedCategory === category.id }}
                accessibilityLabel={category.name}
                className="items-center w-20 space-y-2"
              >
                <View
                  className={`size-14 items-center justify-center rounded-2xl border-2 ${
                    selectedCategory === category.id
                      ? "bg-primary/20 border-primary"
                      : "bg-card border-transparent"
                  }`}
                >
                  <Text
                    className={
                      selectedCategory === category.id ? "text-primary" : "text-muted-foreground"
                    }
                  >
                    <Ionicons
                      name={category.icon as IoniconsIconName}
                      size={28}
                      color="currentColor"
                    />
                  </Text>
                </View>
                <Text
                  className={`text-xs font-semibold text-center ${
                    selectedCategory === category.id ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  {category.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </CollapsibleContent>
      </Collapsible>
    </View>
  );
};
