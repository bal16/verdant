import { useThemeColor } from "@/lib/colors";
import Ionicons from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Button } from "../ui/button";
import { Text } from "../ui/text";

export const SyncCard = () => {
  const textMutedColor = useThemeColor("--muted-foreground");

  return (
    <View
      className="flex p-4 mx-4 mb-6 border rounded-2xl border-border bg-card"
      accessible={true}
    >
      <View className="flex-row items-center">
        <View className="flex-1 ml-3">
          <Text variant="p" className="text-2xl font-semibold ">
            Cloud Backup & Sync
          </Text>
          <Text variant="small" className="text-muted-foreground">
            <Ionicons name="cloud-done-outline" color="currentColor" /> {"  "}
            Last Synced: 2 hours ago
          </Text>
        </View>
        <View className="items-center justify-center p-2 rounded bg-muted-foreground/10 size-10 ">
          <Ionicons
            name="sync"
            size={16}
            color={textMutedColor}
            className=" size-full"
          />
        </View>
      </View>
      <View className="items-center w-full mt-4">
        <Button className="w-full">Sync Now</Button>
      </View>
    </View>
  );
};
