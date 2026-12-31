export type DuplicateCandidate = {
  type: "expense" | "income" | "transfer";
  amount: number;
  merchant: string;
  transactionDate: Date | number;
};

export type DuplicateTransaction = {
  id: string;
  type: "expense" | "income" | "transfer";
  amount: number;
  notes: string | null;
  transactionDate: Date | number;
};

export type DuplicateMatch = {
  id: string;
  reason: "same_day_same_type_amount_merchant" | "within_one_day_same_type_amount_merchant";
  dayDistance: number;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeMerchant(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function localDayKey(value: Date | number): string {
  const d = value instanceof Date ? value : new Date(value);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function localDayNumber(value: Date | number): number {
  const d = value instanceof Date ? value : new Date(value);
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / ONE_DAY_MS);
}

export function isWithinOneLocalDay(a: Date | number, b: Date | number): boolean {
  return Math.abs(localDayNumber(a) - localDayNumber(b)) <= 1;
}

export function findPossibleDuplicateTransactions(
  candidate: DuplicateCandidate,
  transactions: readonly DuplicateTransaction[],
): DuplicateMatch[] {
  const candidateMerchant = normalizeMerchant(candidate.merchant);
  if (!candidateMerchant) return [];

  const candidateDay = localDayNumber(candidate.transactionDate);

  return transactions
    .flatMap((tx) => {
      if (tx.type !== candidate.type) return [];
      if (tx.amount !== candidate.amount) return [];

      const txMerchant = normalizeMerchant(tx.notes);
      if (!txMerchant || txMerchant !== candidateMerchant) return [];

      const dayDistance = Math.abs(localDayNumber(tx.transactionDate) - candidateDay);
      if (dayDistance > 1) return [];

      return [
        {
          id: tx.id,
          reason:
            dayDistance === 0
              ? "same_day_same_type_amount_merchant"
              : "within_one_day_same_type_amount_merchant",
          dayDistance,
        } satisfies DuplicateMatch,
      ];
    })
    .sort((a, b) => a.dayDistance - b.dayDistance || a.id.localeCompare(b.id));
}
