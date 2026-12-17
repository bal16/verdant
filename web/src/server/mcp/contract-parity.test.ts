import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';

import type { SyncPayload } from '../sync/sync-contract';
import { mcpProposeTransactionSchema } from './tools/write-tools';

type McpInput = z.infer<typeof mcpProposeTransactionSchema>;
type SyncTransaction = NonNullable<SyncPayload['transactions']>[number];

// propose_transaction -> confirm_transaction crosses two contracts: the MCP
// camelCase input and the sync transaction shape confirm feeds to
// applySyncPush (see the mapping in write-tools.ts confirmDraft). This table
// records the decision for every MCP field; `satisfies` fails to compile if a
// field is added to the MCP schema without naming its sync counterpart, or if
// a counterpart is renamed away from the sync contract.
const syncFieldFor = {
  type: 'type',
  amountIdr: 'amount',
  walletId: 'walletId',
  categoryId: 'categoryId',
  targetWalletId: 'targetWalletId',
  notes: 'notes',
  transactionDateISO: 'transactionDate'
} satisfies Record<keyof McpInput, keyof SyncTransaction>;

describe('MCP propose -> sync transaction contract parity', () => {
  it('decides a sync counterpart for every propose field', () => {
    // ES2022 lib has no Array#toSorted (same note as schema.test.ts), so sort
    // the fresh arrays Object.keys already returns; nothing shared is mutated.
    // oxlint-disable-next-line unicorn/no-array-sort -- ES2022 lib: toSorted is unavailable
    const syncFields = Object.keys(syncFieldFor).sort();
    // oxlint-disable-next-line unicorn/no-array-sort -- ES2022 lib: toSorted is unavailable
    const mcpFields = Object.keys(mcpProposeTransactionSchema.shape).sort();
    expect(syncFields).toEqual(mcpFields);
  });

  it('keeps the mapped field types compatible', () => {
    // Exact matches: the values are passed through unchanged.
    expectTypeOf<McpInput['type']>().toEqualTypeOf<SyncTransaction['type']>();
    expectTypeOf<McpInput['amountIdr']>().toEqualTypeOf<SyncTransaction['amount']>();
    expectTypeOf<McpInput['walletId']>().toEqualTypeOf<SyncTransaction['walletId']>();

    // Optional MCP fields widen into the sync contract's nullable-optional
    // shape (confirm sends null for "absent").
    expectTypeOf<McpInput['categoryId']>().toExtend<SyncTransaction['categoryId']>();
    expectTypeOf<McpInput['targetWalletId']>().toExtend<SyncTransaction['targetWalletId']>();
    expectTypeOf<McpInput['notes']>().toExtend<SyncTransaction['notes']>();

    // transactionDateISO is a full ISO string parsed with new Date() before
    // the sync schema validates it as an instant.
    expectTypeOf<McpInput['transactionDateISO']>().toExtend<string | undefined>();
    expectTypeOf<Date>().toEqualTypeOf<SyncTransaction['transactionDate']>();
  });
});
