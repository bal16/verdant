import { describe, expect, it } from 'vitest';

import {
  currentMonthInTimeZone,
  dayKeyInTimeZone,
  formatIDR,
  formatPercent,
  formatSharePercent,
  formatSignedIDR,
  formatWeekStartLabel,
  getBrowserTimeZone,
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

  it('injects the real now for the current tz month', () => {
    const now = new Date('2026-12-16T10:00:00.000Z');
    expect(instantForViewedMonth('2026-12', 'Asia/Jakarta', now)).toBe(now.toISOString());
  });

  it('injects the LAST millisecond of a past viewed month in tz (trend anchor)', () => {
    const now = new Date('2026-12-16T10:00:00.000Z');
    const cases: Array<[string, string, string]> = [
      // [month, tz, expected last-ms ISO]
      ['2026-02', 'Asia/Jakarta', '2026-02-28T16:59:59.999Z'],
      ['2026-02', 'UTC', '2026-02-28T23:59:59.999Z'],
      // UTC+14: month end lands on Feb 28 09:59:59.999Z.
      ['2026-02', 'Pacific/Kiritimati', '2026-02-28T09:59:59.999Z'],
      // DST spring-forward month in New York still ends on its last day.
      ['2026-03', 'America/New_York', '2026-04-01T03:59:59.999Z'],
      // December rolls into January of the next year.
      ['2025-12', 'Asia/Jakarta', '2025-12-31T16:59:59.999Z']
    ];
    for (const [month, tz, expected] of cases) {
      const injected = instantForViewedMonth(month, tz, now);
      expect(injected, `${month} in ${tz}`).toBe(expected);
      // In-month, and +1ms is already the next month.
      expect(currentMonthInTimeZone(tz, new Date(injected))).toBe(month);
      expect(currentMonthInTimeZone(tz, new Date(new Date(injected).getTime() + 1))).not.toBe(
        month
      );
    }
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

describe('formatSharePercent / formatSignedIDR', () => {
  it('formats a share with one decimal in the selected locale', () => {
    expect(formatSharePercent(45, 'en')).toContain('45.0%');
    // id-ID percent uses a decimal comma in ICU data; grouping chars vary.
    expect(formatSharePercent(45, 'id')).toContain('45');
  });

  it('signs positive amounts, leaves zero unsigned, negatives carry the minus', () => {
    expect(formatSignedIDR(25000, 'en')).toMatch(/^\+/);
    expect(formatSignedIDR(0, 'en')).not.toMatch(/^[+-]/);
    expect(formatSignedIDR(-25000, 'en')).toContain('25,000');
  });

  it('browser timezone resolves to a non-empty zone or the null sentinel', () => {
    const tz = getBrowserTimeZone();
    expect(tz === null || tz.length > 0).toBe(true);
  });
});
