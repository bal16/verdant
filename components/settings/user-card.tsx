import { View } from "react-native";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Text } from "../ui/text";

export const UserCard = () => {
  return (
    <View className="flex p-4 mx-4 mb-6 border rounded-2xl border-border bg-card">
      <View className="flex-row items-center">
        <Avatar fallback="GU" size="lg" />
        <View className="flex-1 ml-3">
          <Text variant="p" className="text-2xl font-semibold">
            Guest User
          </Text>
          <Text variant="small" className="text-muted-foreground">
            Data Stored Locally
          </Text>
        </View>
      </View>
      <View className="items-center w-full mt-4">
        <Button className="w-full">Sign In with Google</Button>
      </View>
    </View>
  );
};
