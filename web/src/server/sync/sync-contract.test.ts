import { describe, expect, it } from 'vitest';

import samplePayloadJson from './fixtures/sample-payload.json';
import { syncPayloadSchema } from './sync-contract';

describe('sync-contract (server copy of the mobile syncPayloadSchema)', () => {
  it('parses the shared sample fixture', () => {
    const payload = syncPayloadSchema.parse(samplePayloadJson);

    expect(payload.wallets).toHaveLength(2);
    expect(payload.categories).toHaveLength(2);
    expect(payload.transactions).toHaveLength(3);
    expect(payload.budgets).toHaveLength(1);
    expect(payload.tombstones).toHaveLength(1);
  });

  it('turns string dates into Date instances across every table', () => {
    const payload = syncPayloadSchema.parse(samplePayloadJson);

    expect(payload.wallets[0].createdAt).toBeInstanceOf(Date);
    expect(payload.wallets[0].updatedAt).toBeInstanceOf(Date);
    expect(payload.categories[0].createdAt).toBeInstanceOf(Date);
    expect(payload.transactions[0].transactionDate).toBeInstanceOf(Date);
    expect(payload.transactions[0].createdAt).toBeInstanceOf(Date);
    expect(payload.transactions[0].updatedAt).toBeInstanceOf(Date);
    expect(payload.budgets[0].startDate).toBeInstanceOf(Date);
    expect(payload.budgets[0].endDate).toBeInstanceOf(Date);
    expect(payload.tombstones[0].deletedAt).toBeInstanceOf(Date);
  });

  it('keeps fixture wallet balances coherent with initialBalance + transactions', () => {
    // wallet-main: 100000 + 500000 income - 75000 expense - 200000 transfer out
    // wallet-savings: 50000 + 200000 transfer in
    const payload = syncPayloadSchema.parse(samplePayloadJson);
    const byId = new Map(payload.wallets.map((wallet) => [wallet.id, wallet]));

    expect(byId.get('wallet-main')?.balance).toBe(325000);
    expect(byId.get('wallet-main')?.initialBalance).toBe(100000);
    expect(byId.get('wallet-savings')?.balance).toBe(250000);
    expect(byId.get('wallet-savings')?.initialBalance).toBe(50000);
  });

  it('defaults every table array to [] when omitted', () => {
    const payload = syncPayloadSchema.parse({});

    expect(payload.tombstones).toEqual([]);
    expect(payload.categories).toEqual([]);
    expect(payload.wallets).toEqual([]);
    expect(payload.budgets).toEqual([]);
    expect(payload.transactions).toEqual([]);
  });

  it('defaults wallet initialBalance to balance when omitted (mobile transform)', () => {
    const payload = syncPayloadSchema.parse({
      wallets: [
        {
          id: 'wallet-legacy',
          name: 'Legacy',
          type: 'cash',
          icon: 'wallet-outline',
          balance: 42000,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ]
    });

    expect(payload.wallets[0].initialBalance).toBe(42000);
  });

  it('accepts number and Date inputs for date fields, like mobile', () => {
    const payload = syncPayloadSchema.parse({
      tombstones: [
        { id: 'tx-gone', tableName: 'transactions', deletedAt: 1768437600000 },
        { id: 'tx-gone-2', tableName: 'wallets', deletedAt: new Date('2026-01-15T00:00:00.000Z') }
      ]
    });

    expect(payload.tombstones[0].deletedAt).toBeInstanceOf(Date);
    expect(payload.tombstones[0].deletedAt.getTime()).toBe(1768437600000);
    expect(payload.tombstones[1].deletedAt).toBeInstanceOf(Date);
  });

  it('preserves nullable transaction fields and rejects garbage dates', () => {
    const payload = syncPayloadSchema.parse(samplePayloadJson);
    const income = payload.transactions.find((txn) => txn.id === 'tx-income-1');
    const expense = payload.transactions.find((txn) => txn.id === 'tx-expense-1');

    expect(income?.syncedAt).toBeNull();
    expect(expense?.syncedAt).toBeUndefined();

    expect(() =>
      syncPayloadSchema.parse({
        tombstones: [{ id: 'tx-gone', tableName: 'transactions', deletedAt: 'not-a-date' }]
      })
    ).toThrow();
  });
});
