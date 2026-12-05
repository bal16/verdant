import type { ITransaction } from "@/services/transaction.service";

export type RelativeDateLabels = { today: string; yesterday: string };

export const formatRelativeDate = (
  date: Date,
  language: "en" | "id" = "en",
  labels?: RelativeDateLabels,
): string => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const isToday =
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isToday) {
    return labels?.today ?? (language === "id" ? "Hari ini" : "Today");
  }
  if (isYesterday) {
    return labels?.yesterday ?? (language === "id" ? "Kemarin" : "Yesterday");
  }

  const locale = language === "id" ? "id-ID" : "en-US";
  return date.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const groupTransactionsByDate = (
  transactions: ITransaction[],
  language: "en" | "id" = "en",
  labels?: RelativeDateLabels,
) => {
  const grouped = transactions.reduce(
    (acc, transaction) => {
      // Use transactionDate (the actual date of the transaction) for display grouping
      const dateStr = formatRelativeDate(transaction.transactionDate, language, labels);
      if (!acc[dateStr]) acc[dateStr] = [];
      acc[dateStr].push(transaction);
      return acc;
    },
    {} as Record<string, ITransaction[]>,
  );

  return Object.entries(grouped).map(([title, data]) => ({
    title,
    data,
  }));
};
