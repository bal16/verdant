import type { ITransaction } from "@/services/transaction.service";

export const formatRelativeDate = (date: Date): string => {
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

  if (isToday) return "Hari ini";
  if (isYesterday) return "Kemarin";

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const groupTransactionsByDate = (transactions: ITransaction[]) => {
  const grouped = transactions.reduce(
    (acc, transaction) => {
      // Use transactionDate (the actual date of the transaction) for display grouping
      const dateStr = formatRelativeDate(transaction.transactionDate);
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
