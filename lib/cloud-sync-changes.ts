/**
 * Structural shape the push-delta filter needs from a sync export:
 * only the timestamp fields it compares, so this stays a pure filter
 * over any payload that carries them (the `getSyncExportData` return
 * type satisfies it without this module importing the DB-coupled
 * sync module).
 */
export interface FilterableSyncPayload {
  tombstones: { deletedAt: Date }[];
  categories: { updatedAt: Date }[];
  wallets: { updatedAt: Date }[];
  budgets: { updatedAt: Date }[];
  transactions: { updatedAt: Date }[];
  exportedAt?: string;
}

const timeOf = (value: Date): number => new Date(value).getTime();

/**
 * Keeps only the rows changed after `watermarkISO` (strictly newer:
 * a row exactly at the watermark was already covered by the push
 * that set it). A null or unparseable watermark keeps everything —
 * a full push is wasteful but always safe under LWW, whereas
 * filtering against a garbage watermark could silently drop rows.
 */
export const collectPushChangesSince = <T extends FilterableSyncPayload>(
  payload: T,
  watermarkISO: string | null,
): T => {
  const watermarkMs = watermarkISO === null ? Number.NaN : Date.parse(watermarkISO);
  if (Number.isNaN(watermarkMs)) {
    return payload;
  }
  return {
    ...payload,
    tombstones: payload.tombstones.filter((row) => timeOf(row.deletedAt) > watermarkMs),
    categories: payload.categories.filter((row) => timeOf(row.updatedAt) > watermarkMs),
    wallets: payload.wallets.filter((row) => timeOf(row.updatedAt) > watermarkMs),
    budgets: payload.budgets.filter((row) => timeOf(row.updatedAt) > watermarkMs),
    transactions: payload.transactions.filter((row) => timeOf(row.updatedAt) > watermarkMs),
  };
};
