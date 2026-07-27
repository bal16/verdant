import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Text } from "../ui/text";

export interface WalletCardProps {
  wallet: { name: string; icon: IoniconsIconName };
}

export const WalletCard = ({ wallet }: WalletCardProps) => {
  return (
    <View className="flex items-center justify-center w-[28%] py-3 border rounded-lg border-border bg-card">
      <View className="p-3 mb-3 rounded-lg bg-muted-foreground/10">
        <Text className="font-semibold">
          <Ionicons name={wallet.icon} size={20} color="currentColor" />
        </Text>
      </View>
      <Text variant="p">{wallet.name}</Text>
    </View>
  );
};
