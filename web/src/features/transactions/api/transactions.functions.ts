import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';

import { MONTH_PARAM_PATTERN } from '@/lib/format';
import { createLogger } from '@/lib/logger';
import { getDb } from '@/server/db/client.server';
import { requireSessionUser } from '@/server/auth/session.server';
import { listTransactions } from '@/server/read/transactions-read.server';

const logger = createLogger('TransactionsFn');

const monthParam = z.string().regex(MONTH_PARAM_PATTERN, 'month must be YYYY-MM with month 01-12');

// Read-only adapter over the Task 11 transactions service. Anonymous
// callers fail closed with the 401 Response from `requireSessionUser`
// (page navigations never reach here: the dashboard guard redirects
// to sign-in first). Service-side invalid input (timezone, month,
// type, instants) is mapped to a clean generic error — no echoed
// filter values, no stack. `dateFromISO`/`dateToISO` pass through as
// exact instants per the service contract.
export const listTransactionsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      timeZone: z.string().min(1),
      month: monthParam.optional(),
      dateFromISO: z.string().min(1).optional(),
      dateToISO: z.string().min(1).optional(),
      walletId: z.string().min(1).optional(),
      categoryId: z.string().min(1).optional(),
      type: z.enum(['income', 'expense', 'transfer']).optional(),
      search: z.string().max(200).optional(),
      page: z.number().int().min(1),
      pageSize: z.number().int().min(1).max(100)
    })
  )
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      return await listTransactions(getDb(), {
        userId: user.id,
        timeZone: data.timeZone,
        ...(data.month ? { month: data.month } : {}),
        ...(data.dateFromISO ? { dateFromISO: data.dateFromISO } : {}),
        ...(data.dateToISO ? { dateToISO: data.dateToISO } : {}),
        ...(data.walletId ? { walletId: data.walletId } : {}),
        ...(data.categoryId ? { categoryId: data.categoryId } : {}),
        ...(data.type ? { type: data.type } : {}),
        ...(data.search ? { search: data.search } : {}),
        page: data.page,
        pageSize: data.pageSize
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.startsWith('Invalid ')) {
        throw new Error('Invalid request parameters.', { cause: error });
      }
      logger.warn('transactions read failed', {
        // Name only: raw service messages can embed caller-supplied
        // values (e.g. a rejected timezone string) that must not
        // land verbatim in logs.
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not load transactions.', { cause: error });
    }
  });
