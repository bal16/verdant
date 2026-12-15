import { SafeArea } from "@/components/ui/safe-area";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { db, expoDb } from "@/db/client";

import "@/lib/i18n";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { useMigrations } from "drizzle-orm/expo-sqlite/migrator";
import { useDrizzleStudio } from "expo-drizzle-studio-plugin";
import Constants from "expo-constants";
import { SplashScreen, Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus, DevSettings, Platform, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AppLockScreen } from "@/components/app-lock/app-lock-screen";
import { createLogger } from "@/lib/logger";
import { hasPin } from "@/services/secure-pin.service";
import { useSettingsStore } from "@/store/useSettingsStore";
import migrations from "@/drizzle/migrations";
import "@/global.css";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";

const logger = createLogger("RootLayout");
const appLockLogger = createLogger("AppLockGate");

// Mencegah SplashScreen menutup otomatis secara prematur
SplashScreen.preventAutoHideAsync();

function AppLockGate({ children }: { children: React.ReactNode }) {
  const isEnabled = useSettingsStore((s) => s.isAppLockEnabled);
  const hasHydrated = useSettingsStore((s) => s._hasHydrated);
  const setIsAppLockEnabled = useSettingsStore((s) => s.setIsAppLockEnabled);
  const [isLocked, setIsLocked] = useState(false);
  const coldStartCheckedRef = useRef(false);
  const prevStateRef = useRef<AppStateStatus>(AppState.currentState);

  // Migration + cold start: run once after settings store hydrates so enabling lock in Settings won't immediately lock
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!hasHydrated || coldStartCheckedRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const exists = await hasPin();
        if (cancelled) return;
        coldStartCheckedRef.current = true;
        if (isEnabled && !exists) {
          setIsAppLockEnabled(false);
          setIsLocked(false);
          return;
        }
        if (isEnabled && exists) {
          setIsLocked(true);
        } else {
          setIsLocked(false);
        }
      } catch (err) {
        if (cancelled) return;
        coldStartCheckedRef.current = true;
        appLockLogger.warn("SecureStore unavailable — auto-disable app lock", {
          err,
          cause: err,
        });
        if (isEnabled) setIsAppLockEnabled(false);
        setIsLocked(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasHydrated, isEnabled, setIsAppLockEnabled]);

  // Background → active locks again if enabled + has PIN (ignores inactive → active from OS biometric dialogs)
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", async (next) => {
      const prev = prevStateRef.current;
      prevStateRef.current = next;
      if (prev === "background" && next === "active" && isEnabled) {
        try {
          const exists = await hasPin();
          if (exists) setIsLocked(true);
        } catch (err) {
          appLockLogger.warn("Failed to check PIN on app active", { err, cause: err });
        }
      }
    });
    return () => sub.remove();
  }, [isEnabled]);

  const handleUnlock = useCallback(() => {
    setIsLocked(false);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {isLocked && <AppLockScreen onUnlock={handleUnlock} />}
    </View>
  );
}

export default function RootLayout() {
  const { t } = useTranslation();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";
  // @ts-expect-error
  const { success, error } = useMigrations(db, migrations);
  const [isReady, setIsReady] = useState(false);
  const [hasTimedOut, setHasTimedOut] = useState(false);
  const [fontsLoaded, fontsError] = useFonts({
    PlusJakartaSans: PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useDrizzleStudio(expoDb);

  // Debug log untuk diagnosa splash stuck
  useEffect(() => {
    logger.debug("Splash status", {
      success,
      error: error?.message,
      fontsLoaded,
      fontsError: fontsError?.message,
      isReady,
      hasTimedOut,
    });
  }, [success, error, fontsLoaded, fontsError, isReady, hasTimedOut]);

  // Fallback: jangan biarkan splash stuck lebih dari 3s - hide segera saat fonts siap
  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded]);

  useEffect(() => {
    const timer = setTimeout(() => {
      logger.warn("Splash fallback hide after 5s", { success, fontsLoaded });
      SplashScreen.hideAsync().catch(() => {});
      setHasTimedOut(true);
      if (!isReady) setIsReady(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [success, fontsLoaded, isReady]);

  useEffect(() => {
    async function initializeApp() {
      if (success) {
        setIsReady(true);
        await SplashScreen.hideAsync().catch(() => {});
      }
      if (fontsError) {
        logger.error("Fonts failed to load", { err: fontsError, cause: fontsError });
        await SplashScreen.hideAsync().catch(() => {});
      }
    }

    initializeApp();
  }, [success, fontsError]);

  // Sembunyikan splash screen jika terjadi error migrasi
  useEffect(() => {
    if (error) {
      logger.error("Splash migration error", { err: error, cause: error });
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [error]);

  // Jika terjadi error pada migrasi database
  if (error) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <BottomSheetModalProvider>
          <ThemeProvider defaultTheme="system">
            <SafeArea variant="default" edges={["top", "left", "right"]}>
              <View
                style={{
                  flex: 1,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 20,
                  gap: 12,
                }}
              >
                <Text style={{ fontSize: 18, fontWeight: "600" }}>{t("database_error_title")}</Text>
                <Text style={{ textAlign: "center" }}>{t("database_error_message")}</Text>
                <Button
                  variant="outline"
                  onPress={() => {
                    try {
                      DevSettings.reload();
                    } catch (reloadError) {
                      logger.warn("Database reload retry failed", {
                        err: reloadError,
                        cause: reloadError,
                      });
                    }
                  }}
                >
                  {t("onboarding_retry")}
                </Button>
                <Text style={{ fontSize: 12, opacity: 0.6 }}>
                  {t("app_version", { version: appVersion })}
                </Text>
              </View>
            </SafeArea>
          </ThemeProvider>
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    );
  }

  // Jika fonts belum siap, tahan splash. DB pending tidak block UI setelah timeout.
  if (!fontsLoaded && !hasTimedOut) {
    return null;
  }
  // Tampilkan loading DB jika masih migrasi, tapi jangan null (biar splash sudah hide)
  if (!success && !hasTimedOut && !error) {
    // Match the splash surface (app.json: #09090b in both modes) so the
    // handoff from splash to loading does not flash a different background.
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            gap: 12,
            backgroundColor: "#09090b",
          }}
        >
          <Text style={{ color: "#ffffff" }}>{t("loading_database")}</Text>
          <Text style={{ color: "#a1a1aa", fontSize: 12 }}>
            {t("app_version", { version: appVersion })}
          </Text>
        </View>
      </GestureHandlerRootView>
    );
  }

  // Render utama setelah semuanya siap
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BottomSheetModalProvider>
        <ThemeProvider defaultTheme="system">
          <SafeArea variant="default" edges={["top", "left", "right"]}>
            <AppLockGate>
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: "slide_from_right",
                  gestureEnabled: true,
                }}
              >
                <Stack.Screen
                  name="onboarding"
                  options={{ headerShown: false, gestureEnabled: false }}
                />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                  name="wallets"
                  options={{
                    presentation: "modal",
                    animation: "slide_from_bottom",
                    gestureEnabled: true,
                  }}
                />
                <Stack.Screen
                  name="categories"
                  options={{
                    presentation: "modal",
                    animation: "slide_from_bottom",
                    gestureEnabled: true,
                  }}
                />
                {/* Gesture dismiss disabled so a half-entered transaction is never discarded by an accidental swipe; close button/back remain. */}
                <Stack.Screen
                  name="add-transaction"
                  options={{
                    presentation: "modal",
                    animation: "slide_from_bottom",
                    gestureEnabled: false,
                  }}
                />
              </Stack>
            </AppLockGate>
          </SafeArea>
        </ThemeProvider>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
