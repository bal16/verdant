import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SettingRow } from "@/components/settings/setting-row";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { createLogger } from "@/lib/logger";
import {
  getAllowlist,
  getListenerStatus,
  isSupported,
  openListenerSettings,
  requestPostNotificationsAsync,
  setAllowlist,
} from "@/modules/verdant-notification-listener";
import { useNotificationWalletMapStore } from "@/store/useNotificationWalletMapStore";
import { useWalletStore } from "@/store/useWalletStore";

const logger = createLogger("QuickInsertSection");

type Status = {
  listenerEnabled: boolean;
  postNotificationsGranted: boolean;
};

export function QuickInsertSection() {
  const { t } = useTranslation();
  const mutedColor = useThemeColor("--muted-foreground");
  const [status, setStatus] = useState<Status>({
    listenerEnabled: false,
    postNotificationsGranted: false,
  });
  const [allowlist, setAllowlistState] = useState<string[]>([]);
  const [packageInput, setPackageInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const wallets = useWalletStore((s) => s.wallets);
  const fetchWallets = useWalletStore((s) => s.fetchWallets);
  const walletMap = useNotificationWalletMapStore((s) => s.mapping);
  const setWalletForPackage = useNotificationWalletMapStore((s) => s.setWalletForPackage);

  const refresh = useCallback(() => {
    if (!isSupported()) return;
    try {
      const next = getListenerStatus();
      setStatus({
        listenerEnabled: next.listenerEnabled,
        postNotificationsGranted: next.postNotificationsGranted,
      });
      setAllowlistState(getAllowlist());
      setError(null);
    } catch (err) {
      logger.warn("Failed to refresh quick insert status", { err, cause: err });
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      fetchWallets();
    }, [refresh, fetchWallets]),
  );

  // Refresh when returning from system settings.
  useEffect(() => {
    if (!isSupported()) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  if (Platform.OS !== "android" || !isSupported()) {
    return null;
  }

  const handleRequestNotifications = async () => {
    setError(null);
    try {
      await requestPostNotificationsAsync();
    } catch (err) {
      logger.warn("Failed to request POST_NOTIFICATIONS", { err, cause: err });
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      refresh();
    }
  };

  const handleOpenSettings = () => {
    setError(null);
    try {
      openListenerSettings();
    } catch (err) {
      logger.warn("Failed to open notification listener settings", { err, cause: err });
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddPackage = () => {
    const nextPackage = packageInput.trim();
    if (!nextPackage) return;
    setError(null);
    try {
      const next = setAllowlist([...allowlist, nextPackage]);
      setAllowlistState(next);
      setPackageInput("");
      Haptics.selectionAsync().catch(() => {});
    } catch (err) {
      logger.warn("Failed to add allowlist package", { err, cause: err, package: nextPackage });
      setError(err instanceof Error ? err.message : t("quick_insert_allowlist_invalid"));
    }
  };

  const handleRemovePackage = (pkg: string) => {
    setError(null);
    try {
      const next = setAllowlist(allowlist.filter((item) => item !== pkg));
      setAllowlistState(next);
      Haptics.selectionAsync().catch(() => {});
    } catch (err) {
      logger.warn("Failed to remove allowlist package", { err, cause: err, package: pkg });
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
      <SettingRow
        icon="notifications-outline"
        title={t("quick_insert_listener_access")}
        subtitle={status.listenerEnabled ? t("quick_insert_enabled") : t("quick_insert_disabled")}
        trailing={
          <Text className={status.listenerEnabled ? "text-primary" : "text-muted-foreground"}>
            {status.listenerEnabled ? t("quick_insert_on") : t("quick_insert_off")}
          </Text>
        }
      />
      <Separator />
      <SettingRow
        icon="alert-circle-outline"
        title={t("quick_insert_post_notifications")}
        subtitle={
          status.postNotificationsGranted
            ? t("quick_insert_permission_granted")
            : t("quick_insert_permission_not_granted")
        }
        trailing={
          <Text
            className={status.postNotificationsGranted ? "text-primary" : "text-muted-foreground"}
          >
            {status.postNotificationsGranted ? t("quick_insert_on") : t("quick_insert_off")}
          </Text>
        }
      />
      <Separator />

      <View className="px-4 py-4 gap-3">
        <Text className="text-sm text-muted-foreground">{t("quick_insert_intro")}</Text>

        <View className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3">
          <Text className="text-[13px] font-medium text-foreground">
            {t("quick_insert_privacy_warning_title")}
          </Text>
          <Text className="mt-1 text-[13px] text-muted-foreground">
            {t("quick_insert_privacy_warning")}
          </Text>
        </View>

        <View className="flex-row gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onPress={handleRequestNotifications}
          >
            {t("quick_insert_request_notifications")}
          </Button>
          <Button size="sm" variant="outline" className="flex-1" onPress={handleOpenSettings}>
            {t("quick_insert_open_access_settings")}
          </Button>
        </View>

        <Button size="sm" variant="ghost" className="self-start px-0" onPress={refresh}>
          {t("quick_insert_refresh_status")}
        </Button>

        {error ? <Text className="text-[13px] text-destructive">{error}</Text> : null}
      </View>

      <Separator />

      <View className="px-4 py-4 gap-3">
        <Text className="text-base font-medium text-foreground">
          {t("quick_insert_allowlist_title")}
        </Text>
        <Text className="text-[13px] text-muted-foreground">
          {t("quick_insert_allowlist_help")}
        </Text>

        <View className="flex-row items-center gap-2">
          <TextInput
            value={packageInput}
            onChangeText={setPackageInput}
            placeholder={t("quick_insert_package_placeholder")}
            placeholderTextColor={mutedColor}
            autoCapitalize="none"
            autoCorrect={false}
            className="flex-1 rounded-xl border border-border bg-background px-3 py-3 text-foreground"
          />
          <Button size="sm" onPress={handleAddPackage}>
            {t("quick_insert_add_package")}
          </Button>
        </View>

        {allowlist.length === 0 ? (
          <Text className="text-[13px] text-muted-foreground">
            {t("quick_insert_allowlist_empty")}
          </Text>
        ) : (
          <View className="gap-2">
            {allowlist.map((pkg) => (
              <View key={pkg} className="rounded-xl border border-border bg-background px-3 py-2">
                <View className="flex-row items-center justify-between">
                  <Text className="flex-1 pr-3 text-[13px] text-foreground" numberOfLines={1}>
                    {pkg}
                  </Text>
                  <Pressable
                    onPress={() => handleRemovePackage(pkg)}
                    accessibilityRole="button"
                    accessibilityLabel={t("quick_insert_remove_package")}
                    className="rounded-full p-2 active:bg-muted"
                  >
                    <Ionicons name="close-circle-outline" size={20} color={mutedColor} />
                  </Pressable>
                </View>
                <Text className="mt-1 text-[12px] text-muted-foreground">
                  {t("quick_insert_wallet_mapping")}
                </Text>
                {wallets.length === 0 ? (
                  <Text className="mt-1 text-[12px] text-muted-foreground">
                    {t("quick_insert_wallet_empty")}
                  </Text>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingTop: 6 }}
                  >
                    <Pressable
                      onPress={() => {
                        setWalletForPackage(pkg, null);
                        Haptics.selectionAsync().catch(() => {});
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: !walletMap[pkg] }}
                      className={cn(
                        "rounded-full border px-3 py-1.5",
                        walletMap[pkg] ? "border-border" : "border-primary bg-primary/10",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-[12px]",
                          walletMap[pkg] ? "text-muted-foreground" : "text-primary",
                        )}
                      >
                        {t("quick_insert_wallet_default")}
                      </Text>
                    </Pressable>
                    {wallets.map((wallet) => {
                      const selected = walletMap[pkg] === wallet.id;
                      return (
                        <Pressable
                          key={wallet.id}
                          onPress={() => {
                            setWalletForPackage(pkg, wallet.id);
                            Haptics.selectionAsync().catch(() => {});
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          className={cn(
                            "rounded-full border px-3 py-1.5",
                            selected ? "border-primary bg-primary/10" : "border-border",
                          )}
                        >
                          <Text
                            className={cn(
                              "text-[12px]",
                              selected ? "text-primary" : "text-muted-foreground",
                            )}
                          >
                            {wallet.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      <Separator />

      <Pressable
        onPress={() => setShowDisclosure((v) => !v)}
        accessibilityRole="button"
        className="px-4 py-4 active:bg-muted"
      >
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-medium text-foreground">
            {t("quick_insert_disclosure_title")}
          </Text>
          <Ionicons
            name={showDisclosure ? "chevron-up" : "chevron-down"}
            size={18}
            color={mutedColor}
          />
        </View>
        {showDisclosure ? (
          <Text className="mt-3 text-[13px] leading-5 text-muted-foreground">
            {t("quick_insert_disclosure_body")}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}
