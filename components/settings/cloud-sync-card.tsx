import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Alert, View } from "react-native";
import { authClient, isCloudConfigured } from "@/lib/auth-client";
import { resolveConnectStep } from "@/lib/cloud-connect";
import {
  type CloudUser,
  CloudSyncError,
  exportLocalBackup,
  getCurrentCloudUser,
  getLocalDataCounts,
  hasLocalFinancialData,
  type LocalDataCounts,
  runCloudSync,
  signInWithGoogle,
  signOutCloud,
  wipeLocalFinancialData,
} from "@/services/sync-cloud.service";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { CloudConnectDialogs, type ConnectDialogKind } from "./cloud-connect-dialogs";

const EMPTY_COUNTS: LocalDataCounts = { wallets: 0, transactions: 0, budgets: 0, categories: 0 };

/**
 * Cloud account card: Google sign-in state, last-synced status,
 * manual sync, and sign-out. Deliberately separate from SyncCard
 * below it, which now owns only the local file backup section.
 *
 * Connect flow (Task 10): after a successful sign-in, or when a manual
 * sync is parked on an adoption/identity guard, `resolveConnectStep`
 * decides whether to show the adoption dialog (first upload needs
 * explicit consent, spec #14), the identity-switch dialog (local data of
 * another account is never merged, spec #13), or to sync directly.
 * Every transport failure is a generic alert; the persisted identity
 * marker is never cleared on failure.
 */
export const CloudSyncCard = () => {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ error?: string }>();
  const { data: session, isPending, refetch } = authClient.useSession();
  const lastSyncedAtISO = useCloudSyncStore((state) => state.lastSyncedAtISO);
  const isSyncing = useCloudSyncStore((state) => state.isSyncing);
  const lastError = useCloudSyncStore((state) => state.lastError);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectDialog, setConnectDialog] = useState<ConnectDialogKind>(null);
  const [pendingUser, setPendingUser] = useState<CloudUser | null>(null);
  const [adoptionCounts, setAdoptionCounts] = useState<LocalDataCounts>(EMPTY_COUNTS);
  const handledErrorRef = useRef<string | null>(null);

  const user = session?.user ?? null;

  /** `undefined` = transport failure (already alerted), `null` = signed out. */
  const fetchSignedInUser = async (): Promise<CloudUser | null | undefined> => {
    try {
      return await getCurrentCloudUser();
    } catch {
      Alert.alert(t("cloud_sync_failed"));
      return undefined;
    }
  };

  const closeConnectDialog = () => {
    setConnectDialog(null);
    setPendingUser(null);
  };

  const openAdoptionDialog = (connectUser: CloudUser) => {
    setPendingUser(connectUser);
    setAdoptionCounts(getLocalDataCounts());
    setConnectDialog("adoption");
  };

  const openAdoptionForSignedInUser = async () => {
    const connectUser = await fetchSignedInUser();
    if (connectUser === undefined) return;
    if (connectUser === null) {
      Alert.alert(t("cloud_sign_in_required"));
      return;
    }
    openAdoptionDialog(connectUser);
  };

  const openIdentitySwitchDialog = (connectUser: CloudUser) => {
    setPendingUser(connectUser);
    setConnectDialog("identity-switch");
  };

  const openIdentitySwitchForSignedInUser = async () => {
    const connectUser = await fetchSignedInUser();
    if (connectUser === undefined) return;
    if (connectUser === null) {
      Alert.alert(t("cloud_sign_in_required"));
      return;
    }
    openIdentitySwitchDialog(connectUser);
  };

  // Core manual sync; adoption/identity codes are intercepted by the
  // dialogs instead of the generic failure alert.
  const syncNow = async () => {
    try {
      await runCloudSync("manual");
    } catch (err) {
      if (err instanceof CloudSyncError) {
        if (err.code === "adoption-pending" || err.code === "identity-mismatch") {
          // A dialog replaces the generic failure line: drop the code
          // runCloudSync recorded before intercepting it.
          useCloudSyncStore.getState().setSyncingState({ lastError: null });
          if (err.code === "adoption-pending") {
            await openAdoptionForSignedInUser();
          } else {
            await openIdentitySwitchForSignedInUser();
          }
          return;
        }
        if (err.code === "sync-in-progress") {
          return;
        }
      }
      Alert.alert(t("cloud_sync_failed"));
    }
  };

  const runConnectFlow = async () => {
    const connectUser = await fetchSignedInUser();
    if (connectUser === undefined) return; // transport failure: already alerted
    const store = useCloudSyncStore.getState();
    const step = resolveConnectStep({
      storeMarker: store.cloudUserId,
      signedInUserId: connectUser?.id ?? null,
      hasLocalData: hasLocalFinancialData(),
      adoptionPending: store.adoptionPending,
    });
    // Signed out resolves to "sign-in-required"; the `!connectUser` half
    // only narrows the type for the dialog cases below. The identity
    // marker is left untouched.
    if (step === "sign-in-required" || !connectUser) {
      Alert.alert(t("cloud_sign_in_required"));
      return;
    }
    switch (step) {
      case "adoption":
        openAdoptionDialog(connectUser);
        return;
      case "identity-switch":
        openIdentitySwitchDialog(connectUser);
        return;
      case "none":
        // No marker, or a marker for another (empty) account: rebind
        // from revision 0 and push everything (null watermark).
        if (store.cloudUserId !== connectUser.id) {
          store.setCloudUserId(connectUser.id);
          store.prepareFirstSync();
          // A pending adoption belongs to the previous binding; clear it
          // so a later manual sync cannot reopen a stale dialog.
          store.setAdoptionPending(false);
        }
        await syncNow();
    }
  };

  const handleSignIn = async () => {
    setIsAuthenticating(true);
    try {
      await signInWithGoogle();
      await refetch();
      await runConnectFlow();
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSync = async () => {
    if (useCloudSyncStore.getState().adoptionPending) {
      await openAdoptionForSignedInUser();
      return;
    }
    await syncNow();
  };

  const handleSignOut = async () => {
    try {
      setIsAuthenticating(true);
      await signOutCloud();
      await refetch();
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleAdoptionConfirm = async () => {
    if (!pendingUser) return;
    const userId = pendingUser.id;
    closeConnectDialog();
    try {
      setIsConnecting(true);
      const store = useCloudSyncStore.getState();
      // Marker BEFORE the first sync: runCloudSync refuses
      // marker-null + local data even for the "first-login" reason.
      store.setCloudUserId(userId);
      store.prepareFirstSync();
      store.setAdoptionPending(false);
      await runCloudSync("first-login");
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    } finally {
      setIsConnecting(false);
    }
  };

  const handleAdoptionCancel = () => {
    if (pendingUser) {
      const store = useCloudSyncStore.getState();
      // Bind the account but upload nothing; adoptionPending keeps
      // automatic sync parked and the next manual sync reopens this
      // same dialog (spec #14).
      store.setCloudUserId(pendingUser.id);
      store.setAdoptionPending(true);
    }
    closeConnectDialog();
  };

  const handleExportBackup = async () => {
    setConnectDialog(null);
    try {
      setIsConnecting(true);
      await exportLocalBackup();
    } catch {
      Alert.alert(t("export_failed"), t("export_backup_failed_message"));
    } finally {
      setIsConnecting(false);
      // The share sheet returned (or failed): show the identity dialog
      // again instead of silently continuing into the destructive path.
      setConnectDialog("identity-switch");
    }
  };

  const handleWipeConfirm = async () => {
    if (!pendingUser) return;
    const userId = pendingUser.id;
    closeConnectDialog();
    try {
      setIsConnecting(true);
      await wipeLocalFinancialData();
      // The wipe cleared the marker; rebind it to the newly signed-in
      // account before the first pull so runCloudSync does not mistake
      // this for a first-login adoption.
      const store = useCloudSyncStore.getState();
      store.setCloudUserId(userId);
      store.prepareFirstSync();
      store.setAdoptionPending(false);
      await runCloudSync("first-login");
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    } finally {
      setIsConnecting(false);
    }
  };

  const handleIdentityCancel = async () => {
    closeConnectDialog();
    try {
      setIsAuthenticating(true);
      // Keep local data and the old marker intact: signing out leaves
      // the device exactly as the previous account left it.
      await signOutCloud();
      await refetch();
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    } finally {
      setIsAuthenticating(false);
    }
  };

  // OAuth failures (e.g. invite rejection) land back here through the
  // errorCallbackURL deep link with a machine-readable `error` param.
  // Surface it once per value, then clear the param so a remount or
  // navigation does not alert again. Once the param is gone the
  // dedup resets, so a later identical failure alerts again instead
  // of being swallowed by the stale handled value.
  useEffect(() => {
    const errorCode = typeof params.error === "string" ? params.error : undefined;
    if (!errorCode) {
      handledErrorRef.current = null;
      return;
    }
    if (handledErrorRef.current === errorCode) {
      return;
    }
    handledErrorRef.current = errorCode;
    Alert.alert(
      t(errorCode === "EMAIL_NOT_INVITED" ? "cloud_sign_in_not_invited" : "cloud_sync_failed"),
    );
    router.setParams({ error: undefined });
  }, [params.error, router, t]);

  // While the session query resolves, show a neutral placeholder
  // instead of flashing signed-out state.
  const identityLabel = user ? user.name || user.email : t("cloud_not_signed_in");
  const isBusy = isSyncing || isAuthenticating || isConnecting;

  const lastSyncedLabel = lastSyncedAtISO
    ? `${t("cloud_last_synced")}: ${new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(lastSyncedAtISO))}`
    : t("cloud_never_synced");

  return (
    <View className="flex mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
      <View className="flex-row items-center justify-between p-4 border-b border-border/40">
        <View className="flex-1">
          <Text variant="p" className="font-semibold text-lg">
            {t("cloud_title")}
          </Text>
          <Text variant="small" className="text-muted-foreground mt-0.5">
            {isPending ? "…" : identityLabel}
          </Text>
        </View>
      </View>

      <View className="p-4">
        {isPending ? (
          <Button className="w-full" disabled>
            …
          </Button>
        ) : user ? (
          <View className="w-full space-y-2 gap-y-2">
            <Text variant="small" className="font-medium">
              {user.email}
            </Text>
            <Text variant="small" className="text-muted-foreground">
              {lastSyncedLabel}
            </Text>
            <Button className="w-full" onPress={handleSync} disabled={isBusy}>
              {isSyncing ? t("cloud_syncing") : t("cloud_sync_now")}
            </Button>
            {lastError && !isSyncing ? (
              <Text variant="small" className="text-destructive">
                {t("cloud_sync_failed")}
              </Text>
            ) : null}
            <Button
              className="w-full bg-muted/30"
              variant="outline"
              onPress={handleSignOut}
              disabled={isBusy}
            >
              {t("cloud_sign_out")}
            </Button>
          </View>
        ) : isCloudConfigured ? (
          <Button className="w-full" onPress={handleSignIn} disabled={isBusy}>
            {isAuthenticating ? t("cloud_signing_in") : t("cloud_sign_in_google")}
          </Button>
        ) : (
          <View className="w-full space-y-2 gap-y-2">
            <Button className="w-full" disabled>
              {t("cloud_sign_in_google")}
            </Button>
            <Text variant="small" className="text-muted-foreground">
              {t("cloud_not_configured")}
            </Text>
          </View>
        )}
      </View>

      <CloudConnectDialogs
        dialog={connectDialog}
        counts={adoptionCounts}
        busy={isBusy}
        onCancelAdoption={handleAdoptionCancel}
        onConfirmAdoption={handleAdoptionConfirm}
        onCancelIdentitySwitch={handleIdentityCancel}
        onExportBackup={handleExportBackup}
        onRequestWipe={() => setConnectDialog("wipe-confirm")}
        onDismissWipeConfirm={() => setConnectDialog("identity-switch")}
        onConfirmWipe={handleWipeConfirm}
      />
    </View>
  );
};
