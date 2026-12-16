import { isValidMonthParam } from '@/lib/format';

// URL search parsing for the dashboard pages (TanStack Router
// `validateSearch` + `loaderDeps` pattern). Invalid values are
// dropped rather than injected as defaults, so the router
// canonicalizes a tampered URL back to the clean one.

export const parseMonthSearch = (value: unknown): string | undefined =>
  isValidMonthParam(value) ? value : undefined;

export const parseStringSearch = (value: unknown, maxLength = 200): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLength) : undefined;
};

export const parsePositiveIntSearch = (value: unknown, fallback: number, max: number): number => {
  const parsed = typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
};

export const parseTypeSearch = (value: unknown): 'income' | 'expense' | 'transfer' | undefined =>
  value === 'income' || value === 'expense' || value === 'transfer' ? value : undefined;
