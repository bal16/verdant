import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatIDR } from '@/lib/format';
import type { WebLocale } from '@/lib/i18n';
import { useLocaleCopy } from '@/lib/locale-context';

export interface CashflowPeriod {
  incomeIdr: number;
  expenseIdr: number;
  netIdr: number;
}

function PeriodRow({
  label,
  period,
  locale
}: {
  label: string;
  period: CashflowPeriod;
  locale: WebLocale;
}) {
  const { copy } = useLocaleCopy();
  return (
    <div className='flex flex-col gap-2 rounded-lg border p-3'>
      <p className='text-sm font-medium'>{label}</p>
      <dl className='grid grid-cols-3 gap-2 text-sm'>
        <div>
          <dt className='text-xs text-muted-foreground'>{copy.common.income}</dt>
          <dd className='font-medium text-emerald-600 tabular-nums dark:text-emerald-400'>
            {`+${formatIDR(period.incomeIdr, locale)}`}
          </dd>
        </div>
        <div>
          <dt className='text-xs text-muted-foreground'>{copy.common.expense}</dt>
          <dd className='font-medium text-rose-600 tabular-nums dark:text-rose-400'>
            {period.expenseIdr === 0 ? formatIDR(0, locale) : formatIDR(-period.expenseIdr, locale)}
          </dd>
        </div>
        <div>
          <dt className='text-xs text-muted-foreground'>{copy.common.net}</dt>
          <dd className='font-medium tabular-nums'>{formatIDR(period.netIdr, locale)}</dd>
        </div>
      </dl>
    </div>
  );
}

// Current-vs-previous cashflow summary shared by overview/analytics.
export function CashflowSummary({
  current,
  previous,
  currentLabel,
  previousLabel,
  locale
}: {
  current: CashflowPeriod;
  previous: CashflowPeriod;
  currentLabel: string;
  previousLabel: string;
  locale: WebLocale;
}) {
  const { copy } = useLocaleCopy();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{copy.analytics.cashflowTitle}</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-3 sm:grid-cols-2'>
        <PeriodRow label={currentLabel} period={current} locale={locale} />
        <PeriodRow label={previousLabel} period={previous} locale={locale} />
      </CardContent>
    </Card>
  );
}
