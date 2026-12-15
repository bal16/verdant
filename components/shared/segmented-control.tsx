import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Pressable, type LayoutChangeEvent, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs } from "@/components/ui/animate";
import { Text } from "@/components/ui/text";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  label: string;
  value: T;
  icon?: IoniconsIconName;
  activeClassName?: string;
  activeTextClassName?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

export const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) => {
  const isReducedMotionEnabled = useReducedMotion();
  const [optionLayouts, setOptionLayouts] = useState<
    Partial<Record<T, { x: number; width: number }>>
  >({});
  const pillX = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const hasPositionedRef = useRef(false);

  const activeOption = options.find((option) => option.value === value);
  const pillClassName = activeOption?.activeClassName ?? "bg-card border-border";

  useEffect(() => {
    const activeLayout = optionLayouts[value];
    if (!activeLayout) return;
    // Snap on the first measured layout instead of sliding in from x=0/width=0.
    if (isReducedMotionEnabled || !hasPositionedRef.current) {
      pillX.value = activeLayout.x;
      pillWidth.value = activeLayout.width;
    } else {
      pillX.value = withSpring(activeLayout.x, springs.snappy);
      pillWidth.value = withSpring(activeLayout.width, springs.snappy);
    }
    hasPositionedRef.current = true;
  }, [isReducedMotionEnabled, optionLayouts, pillWidth, pillX, value]);

  const pillStyle = useAnimatedStyle(() => ({
    width: pillWidth.value,
    transform: [{ translateX: pillX.value }],
  }));

  const handleOptionLayout =
    (optionValue: T) =>
    (event: LayoutChangeEvent): void => {
      const { x, width } = event.nativeEvent.layout;
      setOptionLayouts((previous) => {
        const previousLayout = previous[optionValue];
        if (previousLayout?.x === x && previousLayout?.width === width) return previous;
        return { ...previous, [optionValue]: { x, width } };
      });
    };

  return (
    <View className="relative flex-row p-1 bg-muted/50 rounded-xl">
      {/* Two-layer pill: the animated outer carries no className because
          unregistered animated components get no NativeWind conversion on
          native; the inner plain View carries the visual classes. top/bottom
          4 mirrors the container's p-1 so the pill aligns with the options. */}
      <Animated.View
        pointerEvents="none"
        style={[pillStyle, { position: "absolute", top: 4, bottom: 4, left: 0 }]}
      >
        <View style={{ flex: 1 }} className={cn("rounded-lg border", pillClassName)} />
      </Animated.View>
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (isActive) return;
              Haptics.selectionAsync();
              onChange(option.value);
            }}
            onLayout={handleOptionLayout(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={option.label}
            className="flex-1 min-h-11 flex-row items-center justify-center gap-1.5 px-3 rounded-lg"
          >
            <Text
              className={cn(
                "text-sm",
                isActive
                  ? cn("font-semibold text-foreground", option.activeTextClassName)
                  : "font-medium text-muted-foreground",
              )}
            >
              {option.icon ? <Ionicons name={option.icon} size={16} color="currentColor" /> : null}
              {option.icon ? " " : ""}
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};
