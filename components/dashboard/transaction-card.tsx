import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { Text } from "@/components/ui/text";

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
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const name = transaction.name || t("untitled_transaction");
  const category = transaction.category || t("uncategorized");
  const amountLabel = isHidden
    ? "********"
    : `${transaction.type === "expense" ? "-" : transaction.type === "income" ? "+" : ""}${
        transaction.amount ? formatCurrency(transaction.amount) : formatCurrency(0)
      }`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${category}, ${amountLabel}`}
    >
      <View className="flex-row items-center justify-between w-full p-4 mb-3 border rounded-2xl bg-card border-border">
        <View className="flex-row items-center flex-1 gap-4 mr-3">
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

          <View className="flex-1">
            <Text variant="h4" className="font-semibold" numberOfLines={1}>
              {name}
            </Text>
            <Text variant="p" className="">
              {category}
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
            {amountLabel}
          </Text>
        </View>
      </View>
    </Pressable>
  );
};
