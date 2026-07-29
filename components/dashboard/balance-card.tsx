import type { ITransaction } from "@/services/transaction.service";
import { View } from "react-native";
import { AreaChart } from "../ui/area-chart";
import { Card, CardContent } from "../ui/card";
import { Text } from "../ui/text";
import { useCurrencyFormatter } from "@/lib/currency-utils";

export const BalanceCard = ({
  balance,
  transactions,
}: {
  balance: number;
  transactions: ITransaction[];
}) => {
  const placehoderData = [
    { label: "Start", value: 0 },
    { label: "1", value: 305 },
    { label: "2", value: 237 },
    { label: "End", value: 173 },
  ];
  const transactionData = transactions.map((transaction) => ({
    label: transaction.transactionDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    value: transaction.amount,
  }));
  const data =
    transactions.length > 0
      ? [{ ...placehoderData[0] }, ...transactionData]
      : placehoderData;
  // console.log({ transactionData, data });
  // } else {
  //   const data = [
  //     { label: "Mon", value: 0 },
  //     { label: "Wed", value: 0 },
  //     { label: "Fri", value: 0 },
  //     { label: "Sun", value: 0 },
  //   ];
  // }
  const formatCurrency = useCurrencyFormatter();
  return (
    <Card className="mb-3">
      <CardContent>
        <View className="flex-row items-center justify-between mb-3">
          <Text variant="p" className="font-semibold">
            TOTAL BALANCE
          </Text>
          {/* <Badge variant="secondary">+12%</Badge> */}
        </View>
        <Text variant="h2" className="text-4xl">
          {formatCurrency(balance)}
        </Text>
        <AreaChart data={data} showGrid={false} height={75} className="mt-4 " />
      </CardContent>
    </Card>
  );
};
