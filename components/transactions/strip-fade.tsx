import { useId, useState } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useThemeColor } from "@/lib/colors";

// Right-edge fade for horizontal strips: an SVG gradient paints the screen
// background over the last 32px so chips dissolve instead of hard-clipping.
// The SVG gets numeric dimensions from onLayout because percentage sizes are
// unreliable inside an absolutely positioned overlay.
export const StripFade = () => {
  const backgroundColor = useThemeColor("--background");
  const gradientId = `stripFade${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [size, setSize] = useState({ width: 0, height: 0 });

  return (
    <View
      pointerEvents="none"
      className="absolute inset-y-0 right-0 w-8"
      onLayout={(event) => setSize(event.nativeEvent.layout)}
    >
      {size.width > 0 && size.height > 0 ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
              <Stop offset="0" stopColor={backgroundColor} stopOpacity={0} />
              <Stop offset="1" stopColor={backgroundColor} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.width} height={size.height} fill={`url(#${gradientId})`} />
        </Svg>
      ) : null}
    </View>
  );
};
