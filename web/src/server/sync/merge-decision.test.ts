import { describe, expect, it } from 'vitest';

import { shouldApplyRecord, shouldApplyTombstone } from './merge-decision';

// Predicate semantics mirror the mobile importSyncData merge
// (services/sync.module.ts): Phase 2 applies an incoming record only
// when no tombstone covers it and it is strictly newer than the local
// row; Phase 1 applies an incoming tombstone only when the local
// record is absent or strictly older than the deletion.

describe('shouldApplyRecord', () => {
  it('applies when there is no existing record and no tombstone', () => {
    expect(shouldApplyRecord(null, null, 1000)).toBe(true);
  });

  it('record newer than existing wins; older/equal loses', () => {
    expect(shouldApplyRecord(1000, null, 2000)).toBe(true);
    expect(shouldApplyRecord(2000, null, 1000)).toBe(false);
    expect(shouldApplyRecord(1000, null, 1000)).toBe(false);
  });

  it('tombstone at exactly deletedAt blocks the record', () => {
    expect(shouldApplyRecord(null, 1000, 1000)).toBe(false);
    expect(shouldApplyRecord(null, 2000, 1000)).toBe(false);
  });

  it('strictly newer record clears tombstone', () => {
    expect(shouldApplyRecord(null, 1000, 1001)).toBe(true);
  });

  it('tombstone blocks even when the record would beat the existing row', () => {
    // Existing row is older than the incoming edit, but the tombstone
    // is newer than both: the deletion still wins.
    expect(shouldApplyRecord(500, 2000, 1000)).toBe(false);
  });

  it('applies when record is strictly newer than both existing row and tombstone', () => {
    expect(shouldApplyRecord(100, 500, 1000)).toBe(true);
  });

  it('equal existing row loses even without a tombstone', () => {
    expect(shouldApplyRecord(1000, 500, 1000)).toBe(false);
  });
});

describe('shouldApplyTombstone', () => {
  it('applies when there is no local record and no local tombstone', () => {
    expect(shouldApplyTombstone(null, null, 1000)).toBe(true);
  });

  it('tombstone loses to record with updatedAt == deletedAt', () => {
    expect(shouldApplyTombstone(1000, null, 1000)).toBe(false);
  });

  it('tombstone loses to a strictly newer local record', () => {
    expect(shouldApplyTombstone(2000, null, 1000)).toBe(false);
  });

  it('applies over a strictly older local record', () => {
    expect(shouldApplyTombstone(1000, null, 2000)).toBe(true);
  });

  it('refresh applies when no local record and an older tombstone exists', () => {
    // True per the signature: the caller still compares deletedAt
    // values before refreshing the stored tombstone row (mobile only
    // updates when incomingDeletedMs > existing deletedAt).
    expect(shouldApplyTombstone(null, 1000, 2000)).toBe(true);
  });

  it('stale tombstone refresh stays the caller job when a newer tombstone exists', () => {
    // The predicate only gates on the local record; comparing against
    // the existing tombstone's deletedAt is deliberately left to the
    // caller (Task 8), exactly as the plan signature specifies.
    expect(shouldApplyTombstone(null, 2000, 1000)).toBe(true);
  });

  it('null existing updatedAt with a tombstone present still applies the deletion', () => {
    expect(shouldApplyTombstone(null, 1000, 1000)).toBe(true);
  });
});
