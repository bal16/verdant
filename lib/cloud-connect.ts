/**
 * Pure connect-flow decision for the cloud sync card.
 *
 * Runs after a successful Google sign-in (or a parked manual sync) and
 * decides which dialog, if any, must stand between the signed-in account
 * and a sync cycle. Kept free of React Native/Expo imports so a plain bun
 * script can exercise every branch without a device or emulator.
 */
export type ConnectStep = "none" | "adoption" | "identity-switch" | "sign-in-required";

export interface ConnectStepParams {
  /** Persisted `cloudUserId` marker: the account the local DB belongs to. */
  storeMarker: string | null;
  /** Better Auth user id of the current session; null when signed out. */
  signedInUserId: string | null;
  /** Any rows in wallets/transactions/budgets/categories. */
  hasLocalData: boolean;
  /** Adoption was offered before and cancelled (no upload happened). */
  adoptionPending: boolean;
}

/**
 * Resolution order is deliberate:
 *
 * 1. No signed-in user: nothing can be connected yet, so the caller must
 *    ask for a sign-in first. Only reachable from a parked manual sync,
 *    since the sign-in button itself establishes the session.
 * 2. No marker: the local database was never bound to an account.
 *    - with local data, uploading it requires explicit adoption consent
 *      (spec decision #14: no silent first upload);
 *    - with an empty database there is nothing to protect, so the caller
 *      may bind the marker and sync directly.
 * 3. Marker differs from the signed-in account: the device holds another
 *    account's data. Merging it into the new account is never allowed
 *    (spec decision #13), so the identity-switch dialog is required while
 *    data exists. With an empty database the marker can simply be
 *    re-pointed at the new account.
 * 4. Marker matches: same-account re-login. A previously cancelled
 *    adoption must be offered again; otherwise no dialog is needed and
 *    the caller can sync normally.
 */
export const resolveConnectStep = ({
  storeMarker,
  signedInUserId,
  hasLocalData,
  adoptionPending,
}: ConnectStepParams): ConnectStep => {
  if (signedInUserId === null) {
    return "sign-in-required";
  }
  if (storeMarker === null) {
    return hasLocalData ? "adoption" : "none";
  }
  if (storeMarker !== signedInUserId) {
    return hasLocalData ? "identity-switch" : "none";
  }
  return adoptionPending ? "adoption" : "none";
};
