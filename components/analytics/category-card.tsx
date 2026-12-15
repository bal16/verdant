import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { ListRow } from "@/components/shared/list-row";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { useThemeColor } from "@/lib/colors";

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
  sharePercent?: number;
}

export const CategoryCard = ({ category, isHidden, sharePercent }: CategoryCardProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const foregroundColor = useThemeColor("--foreground");

  const countLabel = t("transactions_count", { count: category.totalTransaction || 0 });
  const subtitle =
    sharePercent === undefined ? countLabel : `${countLabel} · ${sharePercent.toFixed(0)}%`;

  const amountLabel = isHidden
    ? "********"
    : `${category.type === "expense" ? "-" : "+"}${
        category.amount ? formatCurrency(category.amount) : formatCurrency(0)
      }`;

  return (
    <ListRow
      icon={category.icon}
      iconColor={category.color || foregroundColor}
      title={category.name}
      subtitle={subtitle}
      amountLabel={amountLabel}
      amountClassName={
        isHidden ? "text-foreground" : category.type === "expense" ? "text-expense" : "text-income"
      }
      accessibilityLabel={`${category.name}, ${countLabel}, ${amountLabel}`}
    />
  );
};
