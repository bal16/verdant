import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Text } from "../ui/text";
import { useCurrencyFormatter } from "@/lib/currency-utils";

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
}

export const CategoryCard = ({ category }: CategoryCardProps) => {
  const formatCurrency = useCurrencyFormatter();

  return (
    <View className="flex-row items-center justify-between w-full p-4 mb-6 border rounded-lg bg-card border-border">
      <View className="flex-row items-center justify-between gap-10 ">
        <View className="p-3 rounded-xl bg-muted/40">
          <Text>
            <Ionicons name={category.icon as IoniconsIconName} size={24} color={category.color || "currentColor"} />
          </Text>
        </View>

        <View>
          <Text variant="h4" className="font-semibold">
            {category.name || "Sushi Express"}
          </Text>
          <Text variant="p" className="">
            {category.totalTransaction || 0} Transactions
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
          {category.type === "expense" ? "-" : "+"}
          {category.amount ? formatCurrency(category.amount) : formatCurrency(0)}
        </Text>
      </View>
    </View>
  );
};
