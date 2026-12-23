import Ionicons from "@react-native-vector-icons/ionicons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput, View } from "react-native";
import { DateField } from "@/components/shared/date-field";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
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

// Compact meta pills: the note input is the pill itself and only expands
// while focused or non-empty, so an untouched note costs one icon of width.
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
  const [isNoteFocused, setIsNoteFocused] = useState(false);
  const isNoteExpanded = isNoteFocused || notes.length > 0;

  return (
    <View className="mt-3 flex-row items-center gap-2">
      <DateField
        mode="single"
        value={transactionDate}
        onChange={setTransactionDate}
        formatDate={(date) => formatHumanDate(date, t("today"), t("yesterday"), locale)}
        showIcon
        iconPosition="left"
        accessibilityLabel="Transaction date"
        className="flex-none"
        triggerClassName="h-9 min-h-9 min-w-[92px] rounded-full border-border bg-transparent px-3"
      />

      <View
        className={cn(
          "h-9 flex-row items-center gap-1.5 rounded-full border border-border px-3",
          isNoteExpanded ? "flex-1" : "flex-none",
        )}
      >
        <Ionicons name="document-text-outline" size={14} color={mutedColor} />
        <TextInput
          value={notes}
          onChangeText={setNotes}
          onFocus={() => setIsNoteFocused(true)}
          onBlur={() => setIsNoteFocused(false)}
          accessibilityLabel="Note"
          placeholder={t("note_placeholder")}
          placeholderTextColor={mutedColor}
          returnKeyType="done"
          className={cn("h-9 p-0 text-sm text-foreground", isNoteExpanded ? "flex-1" : "w-[58px]")}
        />
      </View>
    </View>
  );
};
