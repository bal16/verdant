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

// --- Transactions search-text <-> URL synchronization -----------------
// WHY this state machine exists: the input owns its text locally
// (typing must not wait for the debounced URL write), but browser
// back/forward navigation changes the URL without touching the
// input. `lastWritten` remembers the last value this component
// itself wrote to the URL; when the URL value changes to something
// else, it is an external change and the input follows. When the
// URL merely echoes our own write, in-flight typing (text ahead of
// lastWritten) must NOT be overwritten.
export interface SearchTextSyncState {
  text: string;
  lastWritten: string | undefined;
  lastExternal: string | undefined;
}

// Returns the identical state object when nothing changed (callers
// can use identity to avoid a render/effect loop).
export const syncSearchTextFromUrl = (
  state: SearchTextSyncState,
  urlValue: string | undefined
): SearchTextSyncState => {
  if (urlValue === state.lastExternal) {
    return state;
  }
  if (urlValue === state.lastWritten) {
    // Our own write landing; keep the (possibly newer) local text.
    return { ...state, lastExternal: urlValue };
  }
  return { text: urlValue ?? '', lastWritten: state.lastWritten, lastExternal: urlValue };
};

// True when the raw address-bar query differs from the sanitized
// params `validateSearch` produced (tampered/extra/defaulted keys),
// so the page can replace the URL with the canonical form once.
export const rawSearchDiffers = (rawSearch: string, expected: Record<string, string>): boolean => {
  const rawParams = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch);
  const rawKeys = [...new Set(rawParams.keys())];
  const expectedKeys = Object.keys(expected);
  if (rawKeys.length !== expectedKeys.length) {
    return true;
  }
  return expectedKeys.some((key) => rawParams.get(key) !== expected[key]);
};
