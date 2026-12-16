// Shared calendar helpers for the dashboard read services. Every
// date bucket (month, week, weekday, budget listing month) is
// computed here in the caller-supplied IANA timezone, mirroring the
// mobile app's device-local Date semantics (start-of-month /
// start-of-week boundaries in `services/transaction.service.ts` and
// `components/budget-sheet.tsx`-generated budget windows).
//
// Buckets are resolved to UTC instants in TypeScript and then applied
// as half-open [start, end) range predicates on the raw timestamptz
// columns, rather than SQL `AT TIME ZONE` / `date_trunc` expressions:
// one helper then governs every bucket (so overview, analytics and
// transactions can never disagree about a boundary), the predicates
// stay index-friendly on (userId, transactionDate), and no database
// timezone database has to agree with the runtime's Intl data.
// Half-open ranges are the instant equivalent of mobile's
// `gte(startOfDay)` / `lte(endOfDay 23:59:59.999)` pairs.

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

// Half-open instant range [start, end).
export interface DateRange {
  start: Date;
  end: Date;
}

export const assertValidTimeZone = (timeZone: string): void => {
  if (typeof timeZone !== 'string' || timeZone.trim() === '') {
    throw new Error('Invalid timeZone: expected an IANA timezone name such as "Asia/Jakarta".');
  }
  try {
    const resolved = new Intl.DateTimeFormat(undefined, { timeZone }).resolvedOptions();
    if (!resolved.timeZone) {
      throw new Error('empty resolved timeZone');
    }
  } catch {
    throw new Error(
      `Invalid timeZone "${timeZone}": expected an IANA timezone name such as "Asia/Jakarta".`
    );
  }
};

export const parseInstant = (value: string, label: string): Date => {
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`Invalid ${label} "${value}": expected a parseable ISO date-time.`);
  }
  return instant;
};

// The `at` instant for period math: explicit param wins, otherwise
// the server clock. Overview/analytics expose this as an optional
// param on top of the plan's {userId, timeZone} shape so tests (and
// Task 12's nowISO injection) can pin "current" deterministically.
export const resolveInstant = (value: string | undefined, label = 'at'): Date =>
  value === undefined ? new Date() : parseInstant(value, label);

const zonedFormatters = new Map<string, Intl.DateTimeFormat>();

const getZonedFormatter = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = zonedFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
    zonedFormatters.set(timeZone, formatter);
  }
  return formatter;
};

interface ZonedParts extends CalendarDate {
  hour: number;
  minute: number;
  second: number;
}

const getZonedParts = (instant: Date, timeZone: string): ZonedParts => {
  const parts = getZonedFormatter(timeZone).formatToParts(instant);
  const valueOf = (type: string): number => {
    const part = parts.find((candidate) => candidate.type === type);
    return part ? Number(part.value) : 0;
  };
  return {
    year: valueOf('year'),
    month: valueOf('month'),
    // hourCycle h23 can still yield hour 24 at midnight in some
    // runtimes; normalize it to 0 of the same day.
    day: valueOf('day'),
    hour: valueOf('hour') % 24,
    minute: valueOf('minute'),
    second: valueOf('second')
  };
};

export const getZonedCalendarDate = (instant: Date, timeZone: string): CalendarDate => {
  const { year, month, day } = getZonedParts(instant, timeZone);
  return { year, month, day };
};

const compareCalendarDates = (a: CalendarDate, b: CalendarDate): number =>
  a.year - b.year || a.month - b.month || a.day - b.day;

export const addCalendarDays = (date: CalendarDate, days: number): CalendarDate => {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day) + days * 86_400_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate()
  };
};

export const addCalendarMonths = (date: CalendarDate, months: number): CalendarDate => {
  const totalMonths = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(totalMonths / 12);
  const month = totalMonths - year * 12 + 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day: Math.min(date.day, daysInMonth) };
};

// Monday-first weekday index (0 = Monday .. 6 = Sunday) of a plain
// calendar date: the timezone-free form of mobile's
// `(getDay() + 6) % 7` in weekday-chart.tsx.
export const mondayIndexOfCalendarDate = (date: CalendarDate): number =>
  (new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay() + 6) % 7;

export const mondayIndexOfInstant = (instant: Date, timeZone: string): number =>
  mondayIndexOfCalendarDate(getZonedCalendarDate(instant, timeZone));

// The UTC instant at which `date` starts (00:00 wall time) in
// `timeZone`, by fixed-point iteration on the zone offset. Zones
// whose midnight is skipped by a DST jump resolve to the first
// instant of the target date instead.
export const zonedDateToInstant = (date: CalendarDate, timeZone: string): Date => {
  const targetUtcMidnight = Date.UTC(date.year, date.month - 1, date.day);
  let instantMs = targetUtcMidnight;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = getZonedParts(new Date(instantMs), timeZone);
    const wallAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    const offsetMs = wallAsUtc - Math.floor(instantMs / 1000) * 1000;
    const nextMs = targetUtcMidnight - offsetMs;
    if (nextMs === instantMs) {
      break;
    }
    instantMs = nextMs;
  }
  let result = new Date(instantMs);
  if (compareCalendarDates(getZonedCalendarDate(result, timeZone), date) < 0) {
    result = new Date(result.getTime() + 3_600_000);
  }
  return result;
};

export const calendarMonthRange = (year: number, month: number, timeZone: string): DateRange => {
  const first = { year, month, day: 1 };
  const nextFirst = addCalendarMonths(first, 1);
  return {
    start: zonedDateToInstant(first, timeZone),
    end: zonedDateToInstant(nextFirst, timeZone)
  };
};

export const monthRangeContaining = (instant: Date, timeZone: string): DateRange => {
  const zoned = getZonedCalendarDate(instant, timeZone);
  return calendarMonthRange(zoned.year, zoned.month, timeZone);
};

export const previousMonthRangeContaining = (instant: Date, timeZone: string): DateRange => {
  const zoned = getZonedCalendarDate(instant, timeZone);
  const previousFirst = addCalendarMonths({ year: zoned.year, month: zoned.month, day: 1 }, -1);
  return calendarMonthRange(previousFirst.year, previousFirst.month, timeZone);
};

export interface WeekRange extends DateRange {
  startDate: CalendarDate;
}

// The Monday-started week containing `instant` in `timeZone`.
export const weekRangeContaining = (instant: Date, timeZone: string): WeekRange => {
  const zoned = getZonedCalendarDate(instant, timeZone);
  const startDate = addCalendarDays(zoned, -mondayIndexOfCalendarDate(zoned));
  return {
    startDate,
    start: zonedDateToInstant(startDate, timeZone),
    end: zonedDateToInstant(addCalendarDays(startDate, 7), timeZone)
  };
};

export const MONTH_PARAM_PATTERN = /^(\d{4})-(\d{2})$/;

export const parseMonthParam = (month: string): { year: number; month: number } => {
  const match = MONTH_PARAM_PATTERN.exec(month);
  const parsedMonth = match ? Number(match[2]) : Number.NaN;
  if (!match || parsedMonth < 1 || parsedMonth > 12) {
    throw new Error(`Invalid month "${month}": expected YYYY-MM.`);
  }
  return { year: Number(match[1]), month: parsedMonth };
};

// Postgres SUM() over integer columns returns bigint, which the pg
// and neon-http drivers surface as a string. IDR amounts are safe
// integers by domain rule, so conversion is accept-only-if-safe:
// null/undefined (empty SUM with COALESCE already applied upstream)
// reads as 0, anything fractional or beyond Number.MAX_SAFE_INTEGER
// is a hard error instead of silently rounded money.
export const toSafeAmount = (value: unknown, label: string): number => {
  if (value === null || value === undefined) {
    return 0;
  }
  const amount =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isSafeInteger(amount)) {
    throw new Error(
      `Unsafe ${label} amount "${String(value)}": expected a safe integer IDR value.`
    );
  }
  return amount;
};

// Escapes LIKE/ILIKE wildcards so a search term is matched literally.
// Postgres uses backslash as the default LIKE escape character, so
// `\%`, `\_` and `\\` in the (parameterized) pattern match the
// literal characters.
export const escapeLikeLiteral = (value: string): string =>
  value.replace(/[\\%_]/g, (char) => `\\${char}`);
