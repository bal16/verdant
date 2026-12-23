import Ionicons from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

export interface PinPadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onBackspaceLongPress?: () => void;
  onBiometrics?: () => void;
  isDisabled?: boolean;
  /** Digit currently hovered by a slide gesture, highlighted while sliding. */
  activeKey?: string | null;
  onDigitPressIn?: (digit: string) => void;
  onDigitPressOut?: (digit: string) => void;
  /** Key height in dp; the lock screen scales it on tall screens. */
  keyHeight?: number;
}

const DIGIT_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

const PIN_PAD_KEY_CLASS =
  "w-full items-center justify-center rounded-full active:bg-muted disabled:opacity-30";

export const PinPad = ({
  onDigit,
  onBackspace,
  onBackspaceLongPress,
  onBiometrics,
  isDisabled = false,
  activeKey = null,
  onDigitPressIn,
  onDigitPressOut,
  keyHeight = 58,
}: PinPadProps) => {
  const foregroundColor = useThemeColor("--foreground");
  const mutedColor = useThemeColor("--muted-foreground");

  return (
    <View className="w-full flex-row flex-wrap">
      {DIGIT_KEYS.map((digit) => (
        <View key={digit} className="w-1/3 p-0.5">
          <AnimatedPressable
            onPress={() => onDigit(digit)}
            onPressIn={() => onDigitPressIn?.(digit)}
            onPressOut={() => onDigitPressOut?.(digit)}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityLabel={`Digit ${digit}`}
            style={{ height: keyHeight }}
            className={cn(PIN_PAD_KEY_CLASS, activeKey === digit && "bg-muted")}
          >
            <Text className="text-2xl font-medium tabular-nums text-foreground">{digit}</Text>
          </AnimatedPressable>
        </View>
      ))}

      <View className="w-1/3 p-0.5">
        {onBiometrics ? (
          <AnimatedPressable
            onPress={onBiometrics}
            disabled={isDisabled}
            accessibilityRole="button"
            accessibilityLabel="Use biometrics"
            style={{ height: keyHeight }}
            className={PIN_PAD_KEY_CLASS}
          >
            <Ionicons name="finger-print" size={24} color={mutedColor} />
          </AnimatedPressable>
        ) : (
          <View style={{ height: keyHeight }} />
        )}
      </View>

      <View className="w-1/3 p-0.5">
        <AnimatedPressable
          onPress={() => onDigit("0")}
          onPressIn={() => onDigitPressIn?.("0")}
          onPressOut={() => onDigitPressOut?.("0")}
          disabled={isDisabled}
          accessibilityRole="button"
          accessibilityLabel="Digit 0"
          style={{ height: keyHeight }}
          className={cn(PIN_PAD_KEY_CLASS, activeKey === "0" && "bg-muted")}
        >
          <Text className="text-2xl font-medium tabular-nums text-foreground">0</Text>
        </AnimatedPressable>
      </View>

      <View className="w-1/3 p-0.5">
        <AnimatedPressable
          onPress={onBackspace}
          onLongPress={onBackspaceLongPress}
          disabled={isDisabled}
          accessibilityRole="button"
          accessibilityLabel="Backspace"
          style={{ height: keyHeight }}
          className={PIN_PAD_KEY_CLASS}
        >
          <Ionicons name="backspace-outline" size={24} color={foregroundColor} />
        </AnimatedPressable>
      </View>
    </View>
  );
};
