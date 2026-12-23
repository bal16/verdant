import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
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
    <AnimatedPressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      accessibilityRole="button"
      accessibilityLabel={
        name === "backspace" ? "Backspace" : name === "00" ? "Double zero" : `Digit ${name}`
      }
      accessibilityHint={name === "backspace" ? "Long press to clear all" : undefined}
      pressScale={0.95}
      className="items-center justify-center w-[31%] h-12 m-1 rounded-2xl active:bg-muted"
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
    </AnimatedPressable>
  );
};
