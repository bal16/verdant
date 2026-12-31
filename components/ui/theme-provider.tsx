import { useSegments } from "expo-router";
import type React from "react";
import { createContext, useCallback, useContext, useEffect } from "react";
import { Appearance, useColorScheme as useNativeColorScheme, View } from "react-native";
import { cn } from "@/lib/utils";
import { type ThemeMode, useSettingsStore } from "@/store/useSettingsStore";

type Theme = ThemeMode;

const ThemeContext = createContext<{
  theme: Theme;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
  className?: string;
}

// Try to detect and use Uniwind's setTheme if available
let uniwindSetTheme: ((theme: string) => void) | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require("uniwind");
  if (mod?.Uniwind?.setTheme) {
    uniwindSetTheme = (theme: string) => mod.Uniwind.setTheme(theme);
  }
} catch {}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  className,
}: ThemeProviderProps) {
  const systemScheme = useNativeColorScheme();
  const theme = useSettingsStore((s) => s.theme);
  const setThemeInStore = useSettingsStore((s) => s.setTheme);

  const effectiveTheme: Theme = theme ?? defaultTheme;
  const resolvedTheme: "light" | "dark" =
    effectiveTheme === "system" ? (systemScheme ?? "light") : effectiveTheme;

  const applyTheme = useCallback((resolved: "light" | "dark", followSystem = false) => {
    if (uniwindSetTheme) {
      uniwindSetTheme(followSystem ? "system" : resolved);
    } else {
      try {
        // Appearance.setColorScheme(x) overrides the OS scheme until reset:
        // passing null restores following the system. Without this, picking an
        // explicit theme makes useColorScheme() return that override forever.
        Appearance.setColorScheme(followSystem ? null : resolved);
      } catch {}
    }
  }, []);

  const setTheme = useCallback(
    (newTheme: Theme) => {
      setThemeInStore(newTheme);
      const resolved = newTheme === "system" ? (systemScheme ?? "light") : newTheme;
      applyTheme(resolved, newTheme === "system");
    },
    [setThemeInStore, systemScheme, applyTheme],
  );

  const toggleTheme = useCallback(() => {
    const current = effectiveTheme === "system" ? (systemScheme ?? "light") : effectiveTheme;
    const next: Theme = current === "dark" ? "light" : "dark";
    setThemeInStore(next);
    applyTheme(next);
  }, [effectiveTheme, systemScheme, setThemeInStore, applyTheme]);

  // Apply theme whenever resolvedTheme changes (including after AsyncStorage rehydration)
  useEffect(() => {
    applyTheme(resolvedTheme, effectiveTheme === "system");
  }, [resolvedTheme, effectiveTheme, applyTheme]);

  let isNavigationReady = false;
  try {
    useSegments();
    isNavigationReady = true;
  } catch {
    isNavigationReady = false;
  }

  if (!isNavigationReady) {
    return (
      <ThemeContext.Provider
        value={{ theme: effectiveTheme, resolvedTheme, setTheme, toggleTheme }}
      >
        {children}
      </ThemeContext.Provider>
    );
  }

  return (
    <ThemeContext.Provider value={{ theme: effectiveTheme, resolvedTheme, setTheme, toggleTheme }}>
      <View
        className={cn(resolvedTheme === "dark" ? "dark" : "", "flex-1 bg-background", className)}
      >
        {children}
      </View>
    </ThemeContext.Provider>
  );
}
