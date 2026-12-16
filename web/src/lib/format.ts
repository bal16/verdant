import { localeTag, type WebLocale } from './i18n';

// The single currency/date formatting module for the dashboard (plan
// Task 12 Step 2). Every amount is an IDR integer; every date is
// formatted with an EXPLICIT IANA timeZone supplied by the caller so
// no server-local timezone ever leaks into a label. Money call sites
// add the `tabular-nums` class themselves.

// Template helper kept for the data-table filters (en-US month/day/year).
export function formatDate(
  date: Date | string | number | undefined,
  opts: Intl.DateTimeFormatOptions = {}
) {
  if (!date) return '';

  try {
    return new Intl.DateTimeFormat('en-US', {
      month: opts.month ?? 'long',
      day: opts.day ?? 'numeric',
      year: opts.year ?? 'numeric',
      ...opts
    }).format(new Date(date));
  } catch {
    return '';
  }
}

export const formatIDR = (amountIdr: number, locale: WebLocale): string =>
  new Intl.NumberFormat(localeTag(locale), {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(amountIdr);

// Compact axis labels (e.g. "Rp1,5 jt" / "Rp1.5M" per locale ICU data).
export const formatIDRCompact = (amountIdr: number, locale: WebLocale): string =>
  new Intl.NumberFormat(localeTag(locale), {
    style: 'currency',
    currency: 'IDR',
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(amountIdr);

// Uncapped budget percent text: the service percent may exceed 100.
export const formatPercent = (percent: number, locale: WebLocale): string =>
  new Intl.NumberFormat(localeTag(locale), {
    style: 'percent',
    maximumFractionDigits: 0
  }).format(percent / 100);

export const getBrowserTimeZone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const zonedParts = (instant: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(instant);

// YYYY-MM of `instant` as seen in `timeZone` (mirrors the server
// services' month bucketing, so defaults agree across the wire).
export const monthInTimeZone = (instant: Date, timeZone: string): string => {
  const parts = zonedParts(instant, timeZone);
  const valueOf = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${valueOf('year')}-${valueOf('month')}`;
};

export const currentMonthInTimeZone = (timeZone: string, now: Date = new Date()): string =>
  monthInTimeZone(now, timeZone);

// Stable tz-local day key (YYYY-MM-DD in `timeZone`) for grouping
// transaction rows by local day.
export const dayKeyInTimeZone = (isoInstant: string, timeZone: string): string => {
  const parts = zonedParts(new Date(isoInstant), timeZone);
  const valueOf = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${valueOf('year')}-${valueOf('month')}-${valueOf('day')}`;
};

export const formatDateInTimeZone = (
  isoInstant: string,
  timeZone: string,
  locale: WebLocale,
  options: Intl.DateTimeFormatOptions = {}
): string =>
  new Intl.DateTimeFormat(localeTag(locale), {
    timeZone,
    ...options
  }).format(new Date(isoInstant));

// Day-group heading: weekday + day/month in the supplied zone.
export const formatDayLabel = (isoInstant: string, timeZone: string, locale: WebLocale): string =>
  formatDateInTimeZone(isoInstant, timeZone, locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

// Transaction row timestamp (date + time) in the supplied zone.
export const formatTransactionDate = (
  isoInstant: string,
  timeZone: string,
  locale: WebLocale
): string =>
  formatDateInTimeZone(isoInstant, timeZone, locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });

// Week axis label for a weeklyTrend bucket. `weekStartISO` is Monday
// 00:00 in the SUPPLIED zone, so formatting must use that same zone —
// formatting in UTC would label the week by the previous (Sunday) day.
export const formatWeekStartLabel = (
  weekStartISO: string,
  timeZone: string,
  locale: WebLocale
): string =>
  formatDateInTimeZone(weekStartISO, timeZone, locale, {
    day: 'numeric',
    month: 'short'
  });

export const MONTH_PARAM_PATTERN = /^(\d{4})-(\d{2})$/;

export const isValidMonthParam = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }
  const match = MONTH_PARAM_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
};

// `YYYY-MM` label (e.g. "February 2026") formatted in the tz. Uses the
// 15th at UTC noon so the label month is the param month in any zone.
export const formatMonthLabel = (
  monthParam: string,
  timeZone: string,
  locale: WebLocale
): string => {
  const match = MONTH_PARAM_PATTERN.exec(monthParam);
  if (!match) {
    return monthParam;
  }
  const instant = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15, 12));
  return new Intl.DateTimeFormat(localeTag(locale), {
    timeZone,
    month: 'long',
    year: 'numeric'
  }).format(instant);
};

// Month arithmetic on YYYY-MM params (pure; year rollover handled).
export const shiftMonthParam = (monthParam: string, deltaMonths: number): string => {
  const match = MONTH_PARAM_PATTERN.exec(monthParam);
  if (!match) {
    return monthParam;
  }
  const total = Number(match[1]) * 12 + (Number(match[2]) - 1) + deltaMonths;
  const year = Math.floor(total / 12);
  const month = total - year * 12 + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
};

// Instant to inject as `at`/`nowISO` for a viewed month: the real now
// when the viewed month IS the current tz month (so weekday/budget
// listing semantics match a live view), otherwise the 15th at UTC
// noon — inside the viewed month in every zone (offsets are < 12h
// from that instant's date in both directions... +14h lands on the
// 16th, still the same month).
export const instantForViewedMonth = (
  monthParam: string,
  timeZone: string,
  now: Date = new Date()
): string => {
  if (monthParam === currentMonthInTimeZone(timeZone, now)) {
    return now.toISOString();
  }
  const match = MONTH_PARAM_PATTERN.exec(monthParam);
  if (!match) {
    return now.toISOString();
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15, 12)).toISOString();
};

export const fillTemplate = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in values ? String(values[key]) : `{${key}}`
  );
