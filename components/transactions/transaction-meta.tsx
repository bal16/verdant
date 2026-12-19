import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { DateField } from "@/components/shared/date-field";
import { Input } from "@/components/ui/input";
import { useThemeColor } from "@/lib/colors";
import { useSettingsStore } from "@/store/useSettingsStore";

const formatHumanDate = (
  date: Date,
  todayLabel: string,
  yesterdayLabel: string,
  locale: string,
) => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return todayLabel;
  if (date.toDateString() === yesterday.toDateString()) return yesterdayLabel;
  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
};

export interface TransactionMetaProps {
  transactionDate: Date;
  setTransactionDate: (date: Date) => void;
  notes: string;
  setNotes: (notes: string) => void;
}

export const TransactionMeta = ({
  transactionDate,
  setTransactionDate,
  notes,
  setNotes,
}: TransactionMetaProps) => {
  const { t } = useTranslation();
  const mutedColor = useThemeColor("--muted-foreground");
  const language = useSettingsStore((s) => s.language);
  const locale = language === "id" ? "id-ID" : "en-US";

  return (
    <View className="flex-row items-center gap-2 px-4 pt-3 pb-1">
      <DateField
        mode="single"
        value={transactionDate}
        onChange={setTransactionDate}
        formatDate={(date) => formatHumanDate(date, t("today"), t("yesterday"), locale)}
      />
      <Input
        value={notes}
        onChangeText={setNotes}
        accessibilityLabel="Note"
        placeholder={t("note_placeholder")}
        placeholderTextColor={mutedColor}
        returnKeyType="done"
        className="flex-1 px-4 min-h-[44px] text-sm border rounded-lg border-border bg-transparent"
      />
    </View>
  );
};
