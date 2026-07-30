import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { Pressable, View } from "react-native";
import { Text } from "../ui/text";

import { useCurrencyFormatter } from "@/lib/currency-utils";

export interface TransactionCardProps {
  transaction: {
    id: string;
    name: string;
    category: string;
    type: "income" | "expense" | "transfer";
    amount: number;
    icon: IoniconsIconName;
  };
  onPress?: () => void;
  isHidden?: boolean;
}

export const TransactionCard = ({ transaction, onPress, isHidden }: TransactionCardProps) => {
  const formatCurrency = useCurrencyFormatter();

  return (
    <Pressable onPress={onPress}>
      <View className="flex-row items-center justify-between w-full p-4 mb-6 border rounded-lg bg-card border-border">
        <View className="flex-row items-center justify-between gap-10 ">
          <View className="p-3 rounded-xl bg-muted/40">
            <Text
              className={
                transaction.type === "expense"
                  ? "text-expense"
                  : transaction.type === "income"
                  ? "text-income"
                  : "text-primary"
              }
            >
              <Ionicons name={transaction.icon} size={24} color="currentColor" />
            </Text>
          </View>

          <View>
            <Text variant="h4" className="font-semibold">
              {transaction.name || "Spent"}
            </Text>
            <Text variant="p" className="">
              {transaction.category || "Food"}
            </Text>
          </View>
        </View>
        {/* expense (-) income (+) transfer (none) */}
        <View>
          <Text
            variant="p"
            className={`text-xl font-semibold ${
              transaction.type === "expense"
                ? "text-expense"
                : transaction.type === "income"
                ? "text-income"
                : "text-primary"
            }`}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {isHidden ? "********" : (
              <>
                {transaction.type === "expense" ? "-" : transaction.type === "income" ? "+" : ""}
                {transaction.amount ? formatCurrency(transaction.amount) : formatCurrency(0)}
              </>
            )}
          </Text>
        </View>
      </View>
    </Pressable>
  );
};
