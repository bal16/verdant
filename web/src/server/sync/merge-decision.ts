// Pure LWW predicates mirroring the mobile importSyncData merge
// (services/sync.module.ts):
//
// - Phase 2 (records): an incoming record is blocked when a
//   tombstone's deletedAt >= its updatedAt, and loses to an existing
//   record unless strictly newer (incoming > existing).
// - Phase 1 (tombstones): an incoming tombstone loses to a local
//   record whose updatedAt >= deletedAt (the record is kept).
//
// Both predicates take millisecond timestamps (or null when the row
// does not exist) so callers stay free of Date plumbing. FK guards
// for parent tombstones and the stale-tombstone refresh comparison
// remain the caller's job (Task 8 apply-push).

export const shouldApplyRecord = (
  existingUpdatedAtMs: number | null,
  tombstoneDeletedAtMs: number | null,
  incomingUpdatedAtMs: number
): boolean => {
  if (tombstoneDeletedAtMs !== null && tombstoneDeletedAtMs >= incomingUpdatedAtMs) {
    return false;
  }
  if (existingUpdatedAtMs !== null && incomingUpdatedAtMs <= existingUpdatedAtMs) {
    return false;
  }
  return true;
};

export const shouldApplyTombstone = (
  existingUpdatedAtMs: number | null,
  // Deliberately not compared here: only the caller knows whether it
  // is inserting a new tombstone row or refreshing an existing one,
  // and mobile refreshes solely when the incoming deletedAt is
  // strictly newer than the stored one.
  existingTombstoneDeletedAtMs: number | null,
  incomingDeletedAtMs: number
): boolean => {
  void existingTombstoneDeletedAtMs;
  if (existingUpdatedAtMs !== null && existingUpdatedAtMs >= incomingDeletedAtMs) {
    return false;
  }
  return true;
};
