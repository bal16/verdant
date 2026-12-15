import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

// Live AccessibilityInfo subscription instead of Reanimated's useReducedMotion:
// the latter is a static app-start snapshot and never rerenders when the OS
// Reduce Motion setting changes mid-session.
export function useReducedMotion(): boolean {
  const [isReducedMotionEnabled, setIsReducedMotionEnabled] = useState(false);

  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (isMounted) setIsReducedMotionEnabled(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setIsReducedMotionEnabled,
    );
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  return isReducedMotionEnabled;
}
