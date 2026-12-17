import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Alert, View } from "react-native";
import { authClient, isCloudConfigured } from "@/lib/auth-client";
import { runCloudSync, signInWithGoogle, signOutCloud } from "@/services/sync-cloud.service";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

/**
 * Cloud account card: Google sign-in state, last-synced status,
 * manual sync, and sign-out. Deliberately separate from SyncCard
 * below it, which now owns only the local file backup section.
 * Every manual-sync failure surfaces the same generic alert in
 * this slice; adoption/identity resolution dialogs (Task 10) will
 * intercept those error codes before this generic path.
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
  const handledErrorRef = useRef<string | null>(null);

  const user = session?.user ?? null;

  const handleSignIn = async () => {
    try {
      setIsAuthenticating(true);
      await signInWithGoogle();
      await refetch();
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSync = async () => {
    try {
      await runCloudSync("manual");
    } catch {
      Alert.alert(t("cloud_sync_failed"));
    }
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
            <Button
              className="w-full"
              onPress={handleSync}
              disabled={isSyncing || isAuthenticating}
            >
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
              disabled={isAuthenticating || isSyncing}
            >
              {t("cloud_sign_out")}
            </Button>
          </View>
        ) : isCloudConfigured ? (
          <Button
            className="w-full"
            onPress={handleSignIn}
            disabled={isAuthenticating || isSyncing}
          >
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
    </View>
  );
};
