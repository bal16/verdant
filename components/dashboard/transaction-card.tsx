import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { ListRow } from "@/components/shared/list-row";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { useThemeColor } from "@/lib/colors";

export interface TransactionDisplaySource {
  type: "income" | "expense" | "transfer";
  notes?: string | null;
  category?: { name: string; icon?: string | null } | null;
  walletId: string;
  targetWalletId?: string | null;
}

export const resolveTransactionDisplay = (
  transaction: TransactionDisplaySource,
  wallets: { id: string; name: string }[],
  t: TFunction,
) => {
  if (transaction.type === "transfer") {
    const fromName = wallets.find((wallet) => wallet.id === transaction.walletId)?.name;
    const toName = transaction.targetWalletId
      ? wallets.find((wallet) => wallet.id === transaction.targetWalletId)?.name
      : undefined;
    const route = [fromName, toName].filter(Boolean).join(" → ");
    return {
      name: transaction.notes || t("transfer"),
      category: route || t("transfer"),
      icon: "swap-horizontal" as IoniconsIconName,
    };
  }
  const walletName = wallets.find((wallet) => wallet.id === transaction.walletId)?.name;
  return {
    name: transaction.notes || transaction.category?.name || t("untitled_transaction"),
    // Subtitle must add information, so it shows the wallet when the title
    // already is the category name instead of repeating the category.
    category: transaction.notes
      ? transaction.category?.name || t("uncategorized")
      : walletName || transaction.category?.name || t("uncategorized"),
    icon: (transaction.category?.icon as IoniconsIconName) || "pricetag-outline",
  };
};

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
  const expenseColor = useThemeColor("--expense");
  const incomeColor = useThemeColor("--income");
  const primaryColor = useThemeColor("--primary");
  const name = transaction.name || t("untitled_transaction");
  const category = transaction.category || t("uncategorized");
  const amountLabel = isHidden
    ? "********"
    : `${transaction.type === "expense" ? "-" : transaction.type === "income" ? "+" : ""}${
        transaction.amount ? formatCurrency(transaction.amount) : formatCurrency(0)
      }`;

  const iconColor =
    transaction.type === "expense"
      ? expenseColor
      : transaction.type === "income"
        ? incomeColor
        : primaryColor;
  const amountClassName = isHidden
    ? "text-foreground"
    : transaction.type === "expense"
      ? "text-expense"
      : transaction.type === "income"
        ? "text-income"
        : "text-primary";

  return (
    <ListRow
      icon={transaction.icon}
      iconColor={iconColor}
      title={name}
      subtitle={category}
      amountLabel={amountLabel}
      amountClassName={amountClassName}
      onPress={onPress}
      accessibilityLabel={`${name}, ${category}, ${amountLabel}`}
    />
  );
};
