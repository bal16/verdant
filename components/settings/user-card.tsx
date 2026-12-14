import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export const UserCard = () => {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");

  const handleGoogleSignIn = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(t("coming_soon_title"), t("google_auth_coming_soon"));
  };

  return (
    <View className="flex p-4 mx-4 mb-4 overflow-hidden border rounded-2xl border-border bg-card">
      <View className="flex-row items-center mb-4">
        <Avatar fallback="L" size="lg" />
        <View className="flex-1 ml-3">
          <Text variant="p" className="text-2xl font-semibold">
            {t("local_profile")}
          </Text>
          <Text variant="small" className="text-muted-foreground">
            {t("profile_subtitle")}
          </Text>
        </View>
      </View>

      <Button
        variant="secondary"
        onPress={handleGoogleSignIn}
        className="flex-row items-center justify-center space-x-2 bg-muted/40"
        icon={<Ionicons name="logo-google" size={18} color={foregroundColor} />}
        textClassName="font-semibold text-foreground"
      >
        {t("sign_in_google")}
      </Button>
    </View>
  );
};
