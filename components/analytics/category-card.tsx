import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Text } from "../ui/text";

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
  return (
    <View className="flex-row items-center justify-between w-full p-4 mb-6 border rounded-lg bg-card border-border">
      <View className="flex-row items-center justify-between gap-10 ">
        <View
          className="p-3 rounded-lg"
          style={{ backgroundColor: `${category.color}33` }}
        >
          <Text className="text-muted-foreground">
            <Ionicons name={category.icon} size={24} color="currentColor" />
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
      {/* expense (-) income (+)<Text */}
      <View
        className={
          category.type === "expense" ? "text-destructive" : "text-green-500"
        }
      >
        <Text variant="p" className="text-xl font-semibold">
          {category.type === "expense" ? "-" : "+"}
          {category.amount ? `Rp${category.amount.toLocaleString()}` : "Rp0"}
        </Text>
      </View>
    </View>
  );
};
