import Ionicons from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { getAuthClient } from "@/lib/auth-client";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";

/**
 * Identity header for Settings. Shows the signed-in cloud account
 * (Google name/email) when a session exists and falls back to the
 * local-profile presentation otherwise. Sign-in itself lives on the
 * Cloud Account page — this card only ever displays identity.
 *
 * `useSession` is a hook from the Better Auth client, so it may only run
 * on a mount that has a configured server: without one this component
 * renders the local presentation and never mounts the session subtree
 * (the store reads above are the only hooks before that branch). Until
 * the persisted store rehydrates, a neutral placeholder is rendered so
 * a configured account never flashes the local profile.
 */
export const UserCard = () => {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");
  const serverUrl = useCloudSyncStore((state) => state.serverUrl);
  const hasHydrated = useCloudSyncStore((state) => state._hasHydrated);

  if (!hasHydrated) {
    return <UserCardLayout iconColor={foregroundColor} title="…" subtitle="…" />;
  }

  if (!serverUrl) {
    return (
      <UserCardLayout
        iconColor={foregroundColor}
        title={t("local_profile")}
        subtitle={t("profile_subtitle")}
      />
    );
  }

  // Keyed by origin: a server change remounts the session hook with the
  // new client instead of reusing the old server's store.
  return <CloudUserCard key={serverUrl} iconColor={foregroundColor} />;
};

const CloudUserCard = ({ iconColor }: { iconColor: string }) => {
  const { t } = useTranslation();
  const { data: session, isPending } = getAuthClient().useSession();
  const cloudUser = session?.user ?? null;

  return (
    <UserCardLayout
      iconColor={iconColor}
      title={isPending ? "…" : cloudUser ? cloudUser.name || cloudUser.email : t("local_profile")}
      subtitle={isPending ? "…" : cloudUser ? cloudUser.email : t("profile_subtitle")}
    />
  );
};

const UserCardLayout = ({
  iconColor,
  title,
  subtitle,
}: {
  iconColor: string;
  title: string;
  subtitle: string;
}) => (
  <View className="flex-row items-center px-4 py-4 mx-4 mb-4 overflow-hidden border rounded-2xl border-border bg-card">
    <Ionicons name="person-outline" size={24} color={iconColor} />
    <View className="flex-1 ml-3">
      <Text variant="p" className="text-base font-semibold">
        {title}
      </Text>
      <Text variant="small" className="text-muted-foreground">
        {subtitle}
      </Text>
    </View>
  </View>
);
