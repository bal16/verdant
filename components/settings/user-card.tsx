import Ionicons from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { authClient } from "@/lib/auth-client";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

/**
 * Identity header for Settings. Shows the signed-in cloud account
 * (Google name/email) when a session exists and falls back to the
 * local-profile presentation otherwise. Sign-in itself lives in
 * CloudSyncCard below — this card only ever displays identity.
 */
export const UserCard = () => {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");
  const { data: session, isPending } = authClient.useSession();
  const cloudUser = session?.user ?? null;

  return (
    <View className="flex-row items-center px-4 py-4 mx-4 mb-4 overflow-hidden border rounded-2xl border-border bg-card">
      <Ionicons name="person-outline" size={24} color={foregroundColor} />
      <View className="flex-1 ml-3">
        <Text variant="p" className="text-base font-semibold">
          {isPending ? "…" : cloudUser ? cloudUser.name || cloudUser.email : t("local_profile")}
        </Text>
        <Text variant="small" className="text-muted-foreground">
          {isPending ? "…" : cloudUser ? cloudUser.email : t("profile_subtitle")}
        </Text>
      </View>
    </View>
  );
};
