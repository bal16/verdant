import { describe, expect, it } from 'vitest';

import {
  currentMonthInTimeZone,
  dayKeyInTimeZone,
  formatIDR,
  formatPercent,
  formatWeekStartLabel,
  instantForViewedMonth,
  isValidMonthParam,
  shiftMonthParam
} from './format';

describe('formatIDR locale grouping', () => {
  it('groups thousands with commas in en-US', () => {
    expect(formatIDR(1500000, 'en')).toContain('1,500,000');
  });

  it('groups thousands with dots in id-ID', () => {
    expect(formatIDR(1500000, 'id')).toContain('1.500.000');
  });

  it('formats zero and negatives without grouping surprises', () => {
    expect(formatIDR(0, 'en')).toContain('0');
    expect(formatIDR(-25000, 'en')).toContain('25,000');
  });
});

describe('formatPercent (uncapped display)', () => {
  it('keeps percents over 100', () => {
    expect(formatPercent(135, 'en')).toBe('135%');
  });

  it('rounds fractional percents for display', () => {
    expect(formatPercent(33.4, 'en')).toBe('33%');
  });
});

describe('month helpers in an explicit timezone', () => {
  it('buckets 2026-01-31T17:30Z into February in Asia/Jakarta, January in UTC', () => {
    const instant = new Date('2026-01-31T17:30:00.000Z');
    expect(currentMonthInTimeZone('Asia/Jakarta', instant)).toBe('2026-02');
    expect(currentMonthInTimeZone('UTC', instant)).toBe('2026-01');
  });

  it('validates YYYY-MM month params', () => {
    expect(isValidMonthParam('2026-12')).toBe(true);
    expect(isValidMonthParam('2026-13')).toBe(false);
    expect(isValidMonthParam('2026-00')).toBe(false);
    expect(isValidMonthParam('2026-1')).toBe(false);
    expect(isValidMonthParam(202612)).toBe(false);
    expect(isValidMonthParam(undefined)).toBe(false);
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonthParam('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthParam('2025-12', 1)).toBe('2026-01');
    expect(shiftMonthParam('2026-06', 13)).toBe('2027-07');
    expect(shiftMonthParam('2026-06', -13)).toBe('2025-05');
  });

  it('injects an instant inside the viewed month', () => {
    const now = new Date('2026-12-16T10:00:00.000Z');
    // Current tz month -> real now.
    expect(instantForViewedMonth('2026-12', 'Asia/Jakarta', now)).toBe(now.toISOString());
    // Past month -> mid-month instant that stays in-month in the zone.
    const past = instantForViewedMonth('2026-02', 'Asia/Jakarta', now);
    expect(currentMonthInTimeZone('Asia/Jakarta', new Date(past))).toBe('2026-02');
    const pastUtc = instantForViewedMonth('2026-02', 'UTC', now);
    expect(currentMonthInTimeZone('UTC', new Date(pastUtc))).toBe('2026-02');
  });
});

describe('week start labels use the supplied timezone', () => {
  it('labels a Jakarta Monday by its Monday date, not the UTC Sunday', () => {
    // Monday 2026-01-05 00:00 Asia/Jakarta == 2026-01-04T17:00Z.
    const weekStartISO = '2026-01-04T17:00:00.000Z';
    const label = formatWeekStartLabel(weekStartISO, 'Asia/Jakarta', 'en');
    expect(label).toContain('5');
    expect(label).not.toContain('4');
    // Same instant formatted in UTC would be the 4th — proving the
    // zone argument is what keeps the label on Monday.
    expect(formatWeekStartLabel(weekStartISO, 'UTC', 'en')).toContain('4');
  });

  it('groups transaction days by tz-local date', () => {
    // 2026-01-31T17:30Z is Feb 1 in Jakarta, Jan 31 in UTC.
    expect(dayKeyInTimeZone('2026-01-31T17:30:00.000Z', 'Asia/Jakarta')).toBe('2026-02-01');
    expect(dayKeyInTimeZone('2026-01-31T17:30:00.000Z', 'UTC')).toBe('2026-01-31');
  });
});
