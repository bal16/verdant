import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { Text } from "@/components/ui/text";

export interface CategoryCardProps {
  category: {
    id: string;
    name: string;
    totalTransaction: number;

    type: "income" | "expense";
    amount: number;
    icon: IoniconsIconName;
    color: string;
  };
  isHidden?: boolean;
}

export const CategoryCard = ({ category, isHidden }: CategoryCardProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();

  return (
    <View className="flex-row items-center justify-between w-full p-4 mb-3 border rounded-2xl bg-card border-border">
      <View className="flex-row items-center flex-1 gap-4 mr-3">
        <View className="p-3 rounded-xl bg-muted/40">
          <Text>
            <Ionicons
              name={category.icon as IoniconsIconName}
              size={24}
              color={category.color || "currentColor"}
            />
          </Text>
        </View>

        <View className="flex-1">
          <Text variant="h4" className="font-semibold" numberOfLines={1}>
            {category.name}
          </Text>
          <Text variant="p" className="">
            {t("transactions_count", { count: category.totalTransaction || 0 })}
          </Text>
        </View>
      </View>
      {/* expense (-) income (+) */}
      <View>
        <Text
          variant="p"
          className={`text-xl font-semibold ${category.type === "expense" ? "text-expense" : "text-income"}`}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {isHidden
            ? "********"
            : `${category.type === "expense" ? "-" : "+"}${
                category.amount ? formatCurrency(category.amount) : formatCurrency(0)
              }`}
        </Text>
      </View>
    </View>
  );
};
