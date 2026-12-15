import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { Pressable } from "react-native";
import { Text } from "@/components/ui/text";

export interface NumpadProps {
  name: string;
  onPress: (name: string) => void;
  onLongPress?: () => void;
}

export const numpadKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "backspace"];

export const Numpad = ({ name, onPress, onLongPress }: NumpadProps) => {
  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress(name);
  };

  const handleLongPress = () => {
    if (onLongPress) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onLongPress();
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      accessibilityRole="button"
      accessibilityLabel={name === "backspace" ? "Backspace" : `Digit ${name}`}
      accessibilityHint={name === "backspace" ? "Long press to clear all" : undefined}
      className="items-center justify-center w-[31%] h-16 m-1 rounded-2xl active:scale-95 active:bg-muted"
    >
      {name === "backspace" ? (
        <Text>
          <Ionicons name="backspace-outline" size={28} color="currentColor" />
        </Text>
      ) : (
        <Text
          className="text-2xl font-semibold text-foreground"
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {name}
        </Text>
      )}
    </Pressable>
  );
};
