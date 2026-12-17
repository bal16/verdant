import { z } from 'zod';

import type { McpTokenScope } from './token.server';
import {
  getAnalyticsInputSchema,
  getAnalyticsTool,
  getOverviewInputSchema,
  getOverviewTool,
  listBudgetsProgressInputSchema,
  listBudgetsProgressTool,
  listCategoriesInputSchema,
  listCategoriesTool,
  listTransactionsInputSchema,
  listTransactionsTool,
  listWalletsInputSchema,
  listWalletsTool,
  type McpToolContext,
  type McpToolResult
} from './tools/read-tools';
import {
  confirmTransactionTool,
  mcpConfirmTransactionSchema,
  mcpProposeTransactionSchema,
  proposeTransactionTool
} from './tools/write-tools';

// Re-exported so route code keeps one registry import surface.
export type { McpToolContext, McpToolResult } from './tools/read-tools';

export interface RegisteredTool {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  requiredScope: McpTokenScope;
  handler: (ctx: McpToolContext, input: unknown) => Promise<McpToolResult>;
}

// The MCP tool surface. Descriptions are English, concise, and state the IDR
// integer unit so the model formats amounts correctly.
export const registeredTools: RegisteredTool[] = [
  {
    name: 'get_overview',
    description:
      'Read the dashboard overview: total balance, wallets, and current/previous month cashflow. Amounts are IDR integers. Optional timeZone (IANA, default Asia/Jakarta) and at (full ISO instant) pin the period.',
    inputSchema: getOverviewInputSchema,
    requiredScope: 'read',
    handler: getOverviewTool
  },
  {
    name: 'list_transactions',
    description:
      'List transactions with optional filters: month (YYYY-MM), dateFromISO/dateToISO, walletId, categoryId, type (income/expense/transfer), notes search, and page/pageSize. Amounts are IDR integers.',
    inputSchema: listTransactionsInputSchema,
    requiredScope: 'read',
    handler: listTransactionsTool
  },
  {
    name: 'get_analytics',
    description:
      'Read analytics: 8-week income/expense trend, Monday-first weekday expense totals, current/previous cashflow, and expense category breakdown. Amounts are IDR integers. Optional timeZone and at.',
    inputSchema: getAnalyticsInputSchema,
    requiredScope: 'read',
    handler: getAnalyticsTool
  },
  {
    name: 'list_budgets_progress',
    description:
      'List budgets overlapping the month of nowISO with amount, spent, percent, and status (under/near/over). Amounts are IDR integers. Optional timeZone (default Asia/Jakarta) and nowISO.',
    inputSchema: listBudgetsProgressInputSchema,
    requiredScope: 'read',
    handler: listBudgetsProgressTool
  },
  {
    name: 'list_wallets',
    description:
      'List wallets (id, name, type, icon, balance). Amounts are IDR integers. Optional timeZone for the overview period math.',
    inputSchema: listWalletsInputSchema,
    requiredScope: 'read',
    handler: listWalletsTool
  },
  {
    name: 'list_categories',
    description: 'List transaction categories (id, name, type, icon, color).',
    inputSchema: listCategoriesInputSchema,
    requiredScope: 'read',
    handler: listCategoriesTool
  },
  {
    name: 'propose_transaction',
    description:
      'Create a DRAFT transaction (no money moves yet): validates type, IDR integer amount, wallet/category ownership and transfer rules, then returns draftId, transactionId and expiresAt (10-minute TTL). Call confirm_transaction with the draftId to post it. Amounts are IDR integers.',
    inputSchema: mcpProposeTransactionSchema,
    requiredScope: 'read_write',
    handler: proposeTransactionTool
  },
  {
    name: 'confirm_transaction',
    description:
      'Execute a draft created by propose_transaction: posts exactly one transaction through the sync path and recalculates wallet balances. Idempotent: a retry after a partial failure recovers the already-saved transaction instead of duplicating it. No money moves without propose then confirm. Amounts are IDR integers.',
    inputSchema: mcpConfirmTransactionSchema,
    requiredScope: 'read_write',
    handler: confirmTransactionTool
  }
];

export const getRegisteredTool = (name: string): RegisteredTool | undefined =>
  registeredTools.find((tool) => tool.name === name);

// A read token satisfies read tools; read_write satisfies everything.
export const isScopeAllowed = (granted: McpTokenScope, required: McpTokenScope): boolean =>
  required === 'read' || granted === 'read_write';
