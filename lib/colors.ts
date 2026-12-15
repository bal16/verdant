import { useUnstableNativeVariable } from "nativewind";

// 1. Dictionary of data types based on your CSS variables
export type ThemeVars =
  | "--background"
  | "--foreground"
  | "--card"
  | "--card-foreground"
  | "--primary"
  | "--primary-foreground"
  | "--secondary"
  | "--secondary-foreground"
  | "--muted"
  | "--muted-foreground"
  | "--accent"
  | "--accent-foreground"
  | "--destructive"
  | "--destructive-foreground"
  | "--border"
  | "--input"
  | "--ring"
  | "--income"
  | "--expense"
  | "--warning"
  | "--warning-foreground";

/**
 * Custom hook to read a NativeWind/Tailwind v4 CSS variable and convert it
 * directly into a valid HSL color string for React Native.
 * @param variableName CSS variable name (example: '--primary')
 * @returns string in 'hsl(H, S, L)' format, or the raw color if not HSL
 */
export const useThemeColor = (variableName: ThemeVars): string => {
  const rawValue = useUnstableNativeVariable(variableName);

  if (!rawValue) {
    return "transparent"; // Fallback when the variable is not found
  }

  // If NativeWind returns an array [H, S, L] (for example [240, "5.9%", "10%"])
  if (Array.isArray(rawValue)) {
    const [h, s, l] = rawValue as [number, string, string];
    return `hsl(${h}, ${s}, ${l})`;
  }

  // If NativeWind returns a space-separated "240 5.9% 10%" string
  if (typeof rawValue === "string" && (rawValue as string).includes(" ")) {
    const parts = (rawValue as string).trim().split(/\s+/);
    if (parts.length === 3) {
      return `hsl(${parts[0]}, ${parts[1]}, ${parts[2]})`;
    }
  }

  // If it is already a valid string format (hex/rgb/hsl string)
  return rawValue as string;
};
