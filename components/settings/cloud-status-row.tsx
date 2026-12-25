import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { SettingRow } from "@/components/settings/setting-row";
import { Text } from "@/components/ui/text";
import { getAuthClient } from "@/lib/auth-client";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";

/**
 * Single Account & sync row on Settings. The session hook may only run
 * once a server origin exists, so it lives in the keyed subcomponent —
 * the same mount discipline as UserCard and the cloud page section.
 */
export const CloudStatusRow = () => {
  const { t } = useTranslation();
  const serverUrl = useCloudSyncStore((state) => state.serverUrl);
  const hasHydrated = useCloudSyncStore((state) => state._hasHydrated);
  const lastError = useCloudSyncStore((state) => state.lastError);
  const mutedColor = useThemeColor("--muted-foreground");
  const router = useRouter();

  const openCloudAccount = () => {
    Haptics.selectionAsync();
    router.push("/cloud-account");
  };

  if (!hasHydrated) {
    return (
      <SettingRow
        icon="cloud-outline"
        title={t("cloud_title")}
        onPress={openCloudAccount}
        trailing={
          <View className="flex-row items-center gap-1">
            <Text className="text-muted-foreground">…</Text>
            <Ionicons name="chevron-forward" size={16} color={mutedColor} />
          </View>
        }
      />
    );
  }

  if (!serverUrl) {
    // A sync error cannot exist before a server is configured; the
    // not-signed-in value also covers a stale error left by a reset.
    return (
      <SettingRow
        icon="cloud-outline"
        title={t("cloud_title")}
        onPress={openCloudAccount}
        trailing={
          <View className="flex-row items-center gap-1">
            <Text className="text-muted-foreground">{t("cloud_status_not_signed_in")}</Text>
            <Ionicons name="chevron-forward" size={16} color={mutedColor} />
          </View>
        }
      />
    );
  }

  return <CloudStatusRowSession key={serverUrl} lastError={lastError} onPress={openCloudAccount} />;
};

const CloudStatusRowSession = ({
  lastError,
  onPress,
}: {
  lastError: string | null;
  onPress: () => void;
}) => {
  const { t } = useTranslation();
  const { data: session, isPending } = getAuthClient().useSession();
  const mutedColor = useThemeColor("--muted-foreground");
  const destructiveColor = useThemeColor("--destructive");
  const user = session?.user ?? null;

  const isSyncFailed = !isPending && !!lastError;
  const value = isPending
    ? "…"
    : isSyncFailed
      ? t("cloud_status_sync_failed")
      : user
        ? user.email
        : t("cloud_status_sign_in_required");

  return (
    <SettingRow
      icon="cloud-outline"
      title={t("cloud_title")}
      onPress={onPress}
      accessibilityLabel={`${t("cloud_title")}, ${value}`}
      trailing={
        <View className="flex-row flex-1 items-center justify-end gap-1">
          <Text
            className={cn(
              "min-w-0 flex-1 text-right",
              isSyncFailed ? "text-destructive" : "text-muted-foreground",
            )}
            numberOfLines={1}
          >
            {value}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={isSyncFailed ? destructiveColor : mutedColor}
          />
        </View>
      }
    />
  );
};
