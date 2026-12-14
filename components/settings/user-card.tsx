import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { Alert, View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export const UserCard = () => {
  const foregroundColor = useThemeColor("--foreground");
  const handleGoogleSignIn = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert("Coming Soon", "Google Authentication will be available in v1.1.");
  };

  return (
    <View className="flex p-4 mx-4 mb-4 overflow-hidden border rounded-2xl border-border bg-card">
      <View className="flex-row items-center mb-4">
        <Avatar fallback="L" size="lg" />
        <View className="flex-1 ml-3">
          <Text variant="p" className="text-2xl font-semibold">
            Local Profile
          </Text>
          <Text variant="small" className="text-muted-foreground">
            Data is stored securely on your device.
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
        Sign in with Google
      </Button>
    </View>
  );
};
