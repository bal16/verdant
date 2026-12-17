import { z } from 'zod';

import type { Db } from '../../db/client.server';
import { getAnalytics } from '../../read/analytics.server';
import { listBudgetsProgress } from '../../read/budgets-read.server';
import { listCategories } from '../../read/categories-read.server';
import { getOverview } from '../../read/overview.server';
import { listTransactions } from '../../read/transactions-read.server';
import type { McpAuthContext } from '../auth-context.server';

// Everything a tool handler receives: the request's Db plus the owner
// context resolved from the bearer token. Tools never take a userId from
// their input.
export interface McpToolContext {
  db: Db;
  auth: McpAuthContext;
}

export interface McpToolResult {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}

// The web app's users are in Indonesia; Jakarta is the documented default so
// month/week buckets match the dashboard unless the model overrides it.
export const DEFAULT_TIME_ZONE = 'Asia/Jakarta';

const timeZoneSchema = z
  .string()
  .min(1)
  .optional()
  .describe('IANA timezone for date buckets, e.g. "Asia/Jakarta". Defaults to Asia/Jakarta.');

const instantSchema = (description: string) =>
  z.iso
    .datetime({ offset: true })
    .optional()
    .describe(`${description} Full ISO date-time with offset, e.g. 2026-02-15T12:00:00+07:00.`);

// Input schemas are the single source of truth: the SDK turns each Zod object
// into the advertised JSON Schema and validates arguments before the handler
// runs, and handlers parse with the same schema when called directly (tests).
export const getOverviewInputSchema = z.object({
  timeZone: timeZoneSchema,
  at: instantSchema('Pins "now" for the current/previous period math.')
});

export const listTransactionsInputSchema = z.object({
  timeZone: timeZoneSchema,
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .describe('Calendar month YYYY-MM in timeZone.'),
  dateFromISO: instantSchema('Only transactions at or after this instant.'),
  dateToISO: instantSchema('Only transactions at or before this instant.'),
  walletId: z.string().min(1).optional().describe('Source or target wallet id.'),
  categoryId: z.string().min(1).optional().describe('Category id.'),
  type: z.enum(['income', 'expense', 'transfer']).optional(),
  search: z.string().optional().describe('Case-insensitive substring of notes.'),
  page: z.number().int().min(1).optional().describe('1-based page number (default 1).'),
  pageSize: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe('Rows per page, 1-100 (default 20).')
});

export const getAnalyticsInputSchema = z.object({
  timeZone: timeZoneSchema,
  at: instantSchema('Pins "now" for the trend and cashflow math.')
});

export const listBudgetsProgressInputSchema = z.object({
  timeZone: timeZoneSchema,
  nowISO: instantSchema('Reference instant for the listed month (default now).')
});

// Wallets come from the overview service, which validates timeZone.
export const listWalletsInputSchema = z.object({
  timeZone: timeZoneSchema
});

// Categories carry no date buckets, so no timeZone input is offered.
export const listCategoriesInputSchema = z.object({});

const textResult = (payload: unknown): McpToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(payload) }]
});

const errorResult = (message: string): McpToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true
});

// Names only the failing fields: Zod issue messages can embed the rejected
// value, and tool errors must never echo financial input back.
const invalidInputMessage = (error: z.ZodError): string => {
  const fields = [...new Set(error.issues.map((issue) => issue.path.join('.') || 'input'))];
  return `Invalid input: ${fields.join(', ')}.`;
};

// Service validation errors name the field in their prefix; the mapped text is
// fixed so the raw message (which may quote the value) never reaches the model.
const SERVICE_ERROR_MESSAGES: ReadonlyArray<readonly [string, string]> = [
  ['Invalid timeZone', 'Invalid timeZone: expected an IANA timezone name such as "Asia/Jakarta".'],
  ['Invalid at', 'Invalid at: expected a full ISO date-time.'],
  ['Invalid nowISO', 'Invalid nowISO: expected a full ISO date-time.'],
  ['Invalid month', 'Invalid month: expected YYYY-MM.'],
  ['Invalid dateFromISO', 'Invalid dateFromISO: expected an ISO date-time.'],
  ['Invalid dateToISO', 'Invalid dateToISO: expected an ISO date-time.'],
  ['Invalid type filter', 'Invalid type: expected income, expense or transfer.']
];

const describeFailure = (error: unknown): string => {
  const message = error instanceof Error ? error.message : '';
  const known = SERVICE_ERROR_MESSAGES.find(([prefix]) => message.startsWith(prefix));
  // Anything else (SQL, driver, unexpected runtime errors) stays generic.
  return known?.[1] ?? 'Tool failed: could not read data.';
};

const runReadTool = async <T>(
  schema: z.ZodType<T>,
  input: unknown,
  read: (parsed: T) => Promise<unknown>
): Promise<McpToolResult> => {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return errorResult(invalidInputMessage(parsed.error));
  }
  try {
    return textResult(await read(parsed.data));
  } catch (error) {
    return errorResult(describeFailure(error));
  }
};

export const getOverviewTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> =>
  runReadTool(getOverviewInputSchema, input, (parsed) =>
    getOverview(ctx.db, {
      userId: ctx.auth.userId,
      timeZone: parsed.timeZone ?? DEFAULT_TIME_ZONE,
      at: parsed.at
    })
  );

export const listTransactionsTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> =>
  runReadTool(listTransactionsInputSchema, input, (parsed) =>
    listTransactions(ctx.db, {
      userId: ctx.auth.userId,
      timeZone: parsed.timeZone ?? DEFAULT_TIME_ZONE,
      month: parsed.month,
      dateFromISO: parsed.dateFromISO,
      dateToISO: parsed.dateToISO,
      walletId: parsed.walletId,
      categoryId: parsed.categoryId,
      type: parsed.type,
      search: parsed.search,
      page: parsed.page ?? 1,
      pageSize: parsed.pageSize ?? 20
    })
  );

export const getAnalyticsTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> =>
  runReadTool(getAnalyticsInputSchema, input, (parsed) =>
    getAnalytics(ctx.db, {
      userId: ctx.auth.userId,
      timeZone: parsed.timeZone ?? DEFAULT_TIME_ZONE,
      at: parsed.at
    })
  );

export const listBudgetsProgressTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> =>
  runReadTool(listBudgetsProgressInputSchema, input, (parsed) =>
    listBudgetsProgress(ctx.db, {
      userId: ctx.auth.userId,
      timeZone: parsed.timeZone ?? DEFAULT_TIME_ZONE,
      nowISO: parsed.nowISO ?? new Date().toISOString()
    })
  );

export const listWalletsTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> =>
  runReadTool(listWalletsInputSchema, input, async (parsed) => {
    const overview = await getOverview(ctx.db, {
      userId: ctx.auth.userId,
      timeZone: parsed.timeZone ?? DEFAULT_TIME_ZONE
    });
    return overview.wallets;
  });

export const listCategoriesTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> =>
  runReadTool(listCategoriesInputSchema, input, () =>
    listCategories(ctx.db, { userId: ctx.auth.userId })
  );
