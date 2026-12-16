import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';

import { Button } from '@/components/ui/button';
import { currentMonthInTimeZone, formatMonthLabel, shiftMonthParam } from '@/lib/format';
import type { WebLocale } from '@/lib/i18n';
import { useLocaleCopy } from '@/lib/locale-context';

// Prev/next viewed-month control shared by overview, transactions,
// analytics, and budgets. The viewed month lives in the URL
// (`month=YYYY-MM`); next is disabled past the current tz month so
// the navigator never wanders into an always-empty future.
export function MonthNavigator({
  month,
  timeZone,
  locale,
  onMonthChange
}: {
  month: string;
  timeZone: string | null;
  locale: WebLocale;
  onMonthChange: (month: string) => void;
}) {
  const { copy } = useLocaleCopy();
  const currentMonth = timeZone ? currentMonthInTimeZone(timeZone) : null;
  const atCurrentMonth = currentMonth !== null && month >= currentMonth;

  return (
    <div className='flex items-center gap-1'>
      <Button
        type='button'
        variant='outline'
        size='icon-sm'
        aria-label={copy.common.previousMonth}
        onClick={() => onMonthChange(shiftMonthParam(month, -1))}
      >
        <CaretLeftIcon />
      </Button>
      <span className='min-w-36 text-center text-sm font-medium tabular-nums'>
        {timeZone ? formatMonthLabel(month, timeZone, locale) : month}
      </span>
      <Button
        type='button'
        variant='outline'
        size='icon-sm'
        aria-label={copy.common.nextMonth}
        disabled={atCurrentMonth}
        onClick={() => onMonthChange(shiftMonthParam(month, 1))}
      >
        <CaretRightIcon />
      </Button>
    </div>
  );
}
