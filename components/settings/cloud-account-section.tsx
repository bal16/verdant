import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Alert, View } from "react-native";
import { getAuthClient } from "@/lib/auth-client";
import { parseServerUrl } from "@/lib/cloud-server-url";
import { resolveConnectStep } from "@/lib/cloud-connect";
import { useThemeColor } from "@/lib/colors";
import {
  type CloudUser,
  changeCloudServer,
  CloudSyncError,
  exportLocalBackup,
  getCurrentCloudUser,
  getLocalDataCounts,
  hasLocalFinancialData,
  type LocalDataCounts,
  runCloudSync,
  signInWithGoogle,
  signOutCloud,
  verifyServerUrl,
  wipeLocalFinancialData,
} from "@/services/sync-cloud.service";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { CloudConnectDialogs, type ConnectDialogKind } from "./cloud-connect-dialogs";

const EMPTY_COUNTS: LocalDataCounts = { wallets: 0, transactions: 0, budgets: 0, categories: 0 };

const SERVER_URL_PLACEHOLDER_DEV = "http://localhost:3000";
const SERVER_URL_PLACEHOLDER_PROD = "https://your-server.example.com";

/**
 * Cloud account page body: server URL setup, Google sign-in state,
 * last-synced status, manual sync, and sign-out, inside one bordered
 * card. The server URL is a required runtime setting (no baked-in
 * default), so the session-dependent UI lives in `CloudAccountContent`,
 * mounted only once an origin exists. Hooks stay unconditional: this
 * component's own hooks all run before the branch, and the session
 * hook runs inside the subcomponent's mount.
 *
 * Connect flow: after a successful sign-in, or when a manual sync is
 * parked on an adoption/identity guard, `resolveConnectStep` decides
 * whether to show the adoption dialog (first upload needs explicit
 * consent, spec #14), the identity-switch dialog (local data of
 * another account is never merged, spec #13), or to sync directly.
 * Every transport failure is a generic alert; the persisted identity
 * marker is never cleared on failure.
 */
export const CloudAccountSection = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ error?: string }>();
  const serverUrl = useCloudSyncStore((state) => state.serverUrl);
  const hasHydrated = useCloudSyncStore((state) => state._hasHydrated);
  const handledErrorRef = useRef<string | null>(null);

  // OAuth failures (e.g. invite rejection) land back here through the
  // errorCallbackURL deep link with a machine-readable `error` param.
  // Surface it once per value, then clear the param so a remount or
  // navigation does not alert again. Once the param is gone the
  // dedup resets, so a later identical failure alerts again instead
  // of being swallowed by the stale handled value. Kept at the root
  // so it still runs while no server URL is configured.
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

  return (
    <View className="mx-4 overflow-hidden border rounded-2xl border-border bg-card">
      {!hasHydrated ? (
        // Neutral placeholder until the persisted origin is rehydrated:
        // rendering the setup form or the session section earlier would
        // flash the wrong state and let input race the rehydration.
        <>
          <IdentityHeader subtitle="…" />
          <View className="p-4">
            <Text variant="small" className="text-muted-foreground">
              …
            </Text>
          </View>
        </>
      ) : serverUrl ? (
        // Keyed by origin: a server change remounts the session hook
        // with the new client instead of reusing the old server's store.
        <CloudAccountContent key={serverUrl} serverUrl={serverUrl} />
      ) : (
        <CloudServerSetupSection />
      )}
    </View>
  );
};

const IdentityHeader = ({ subtitle }: { subtitle: string }) => {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center justify-between p-4 border-b border-border/40">
      <View className="flex-1">
        <Text variant="p" className="font-semibold text-lg">
          {t("cloud_title")}
        </Text>
        <Text variant="small" className="text-muted-foreground mt-0.5">
          {subtitle}
        </Text>
      </View>
    </View>
  );
};

/**
 * First-run state: no server configured yet. Only the URL form is
 * shown - the Google button must not exist before an origin is saved.
 */
const CloudServerSetupSection = () => {
  const { t } = useTranslation();
  const setServerUrl = useCloudSyncStore((state) => state.setServerUrl);

  return (
    <>
      <IdentityHeader subtitle={t("cloud_not_signed_in")} />
      <View className="p-4">
        <ServerUrlForm
          initialValue=""
          submitLabel={t("cloud_server_verify_save")}
          onVerified={setServerUrl}
        />
        <Text variant="small" className="mt-3 text-muted-foreground">
          {t("cloud_data_local_until_signin")}
        </Text>
      </View>
    </>
  );
};

const parseErrorKey = (reason: "empty" | "invalid" | "not-https" | "has-path"): string | null => {
  switch (reason) {
    case "not-https":
      return "cloud_server_url_not_https";
    case "has-path":
      return "cloud_server_url_has_path";
    case "invalid":
      return "cloud_server_url_invalid";
    case "empty":
      return null;
  }
};

interface ServerUrlFormProps {
  initialValue: string;
  submitLabel: string;
  /** Called with the normalized origin only after parsing AND a healthy probe. */
  onVerified: (origin: string) => void;
  onCancel?: () => void;
}

/**
 * Shared URL entry form (first setup and server change). Validation is
 * local parsing first, then a one-shot health probe on submit only -
 * never on mount, so typing an origin does not spam the network.
 */
const ServerUrlForm = ({ initialValue, submitLabel, onVerified, onCancel }: ServerUrlFormProps) => {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialValue);
  const [checking, setChecking] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const trimmed = value.trim();

  const handleSave = async () => {
    const parsed = parseServerUrl(value, { allowInsecureLocal: __DEV__ });
    if (!parsed.ok) {
      const key = parseErrorKey(parsed.reason);
      if (key) setErrorKey(key);
      return;
    }
    setErrorKey(null);
    setChecking(true);
    try {
      const reachable = await verifyServerUrl(parsed.origin);
      if (!reachable) {
        setErrorKey("cloud_server_unreachable");
        return;
      }
      onVerified(parsed.origin);
    } finally {
      setChecking(false);
    }
  };

  return (
    <View className="w-full gap-y-2">
      <Text variant="small" className="font-medium">
        {t("cloud_server_url_label")}
      </Text>
      <Input
        value={value}
        onChangeText={(text) => {
          setValue(text);
          if (errorKey) setErrorKey(null);
        }}
        placeholder={__DEV__ ? SERVER_URL_PLACEHOLDER_DEV : SERVER_URL_PLACEHOLDER_PROD}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        editable={!checking}
      />
      {errorKey ? (
        <Text variant="small" className="text-destructive">
          {t(errorKey)}
        </Text>
      ) : null}
      <View className="flex-row gap-x-2">
        <Button
          className="flex-1"
          onPress={handleSave}
          disabled={!trimmed || checking}
          loading={checking}
        >
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button className="flex-1" variant="outline" onPress={onCancel} disabled={checking}>
            {t("cancel")}
          </Button>
        ) : null}
      </View>
    </View>
  );
};

/**
 * Configured state: identity header, active origin with a change
 * affordance, and the existing sign-in/signed-in/sync flows. Mounted
 * only when `serverUrl` exists, so `getAuthClient().useSession()` is a
 * stable top-level hook of this component.
 */
const CloudAccountContent = ({ serverUrl }: { serverUrl: string }) => {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { data: session, isPending, refetch } = getAuthClient().useSession();
  const lastSyncedAtISO = useCloudSyncStore((state) => state.lastSyncedAtISO);
  const isSyncing = useCloudSyncStore((state) => state.isSyncing);
  const lastError = useCloudSyncStore((state) => state.lastError);
  // Unresolved counts as locked: the gate has not confirmed an unlocked
  // state yet, and a connect dialog must never be actionable before it.
  const appLocked = useSettingsStore((state) => state.isAppLocked || !state._isAppLockResolved);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isChangingServer, setIsChangingServer] = useState(false);
  const [isEditingServer, setIsEditingServer] = useState(false);
  const [connectDialog, setConnectDialog] = useState<ConnectDialogKind>(null);
  const [pendingUser, setPendingUser] = useState<CloudUser | null>(null);
  const [adoptionCounts, setAdoptionCounts] = useState<LocalDataCounts>(EMPTY_COUNTS);

  const mutedColor = useThemeColor("--muted-foreground");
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

  /**
   * Saves a verified origin. Same origin only closes the editor;
   * a different one signs out of the old server and resets account-bound
   * state (local financial data is kept), so it needs the confirm alert.
   */
  const handleChangeServer = (origin: string) => {
    if (origin === serverUrl) {
      setIsEditingServer(false);
      return;
    }
    Alert.alert(t("cloud_server_change_confirm_title"), t("cloud_server_change_confirm_message"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("cloud_server_change_confirm_action"),
        style: "destructive",
        onPress: () => {
          setIsEditingServer(false);
          setIsChangingServer(true);
          void changeCloudServer(origin)
            .catch(() => Alert.alert(t("cloud_sync_failed")))
            .finally(() => setIsChangingServer(false));
        },
      },
    ]);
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
      // The wipe re-armed onboarding; let the index route decide between
      // onboarding (empty account) and dashboard (pull brought data back)
      // instead of leaving the user on an empty dashboard.
      router.replace("/");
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

  // While the session query resolves, show a neutral placeholder
  // instead of flashing signed-out state.
  const identityLabel = user ? user.name || user.email : t("cloud_not_signed_in");
  const isBusy = isSyncing || isAuthenticating || isConnecting || isChangingServer;

  const lastSyncedLabel = lastSyncedAtISO
    ? `${t("cloud_last_synced")}: ${new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(lastSyncedAtISO))}`
    : t("cloud_never_synced");

  return (
    <>
      <IdentityHeader subtitle={isPending ? "…" : identityLabel} />

      <View className="flex-row items-start justify-between gap-2 px-4 pt-3">
        <View className="mt-0.5">
          <Ionicons name="cloud-outline" size={20} color={mutedColor} />
        </View>
        <View className="flex-1">
          <Text variant="small" className="text-muted-foreground">
            {t("cloud_server_active_label")}
          </Text>
          <Text className="font-semibold text-foreground">{serverUrl}</Text>
        </View>
        <Button
          variant="link"
          size="sm"
          className="min-h-0 px-2 py-1"
          onPress={() => setIsEditingServer((editing) => !editing)}
          disabled={isBusy}
        >
          {t("cloud_server_change")}
        </Button>
      </View>

      {isEditingServer ? (
        <View className="px-4 pt-3">
          <ServerUrlForm
            initialValue={serverUrl}
            submitLabel={t("cloud_server_verify_save")}
            onVerified={handleChangeServer}
            onCancel={() => setIsEditingServer(false)}
          />
        </View>
      ) : null}

      <View className="mt-4">
        <Separator />
      </View>

      <View className="p-4">
        {isPending ? (
          <Button className="w-full" disabled>
            …
          </Button>
        ) : user ? (
          <View className="w-full gap-y-2">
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
        ) : (
          <Button className="w-full" onPress={handleSignIn} disabled={isBusy}>
            {isAuthenticating ? t("cloud_signing_in") : t("cloud_sign_in_google")}
          </Button>
        )}
      </View>

      <CloudConnectDialogs
        dialog={connectDialog}
        locked={appLocked}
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
    </>
  );
};
