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
import { useThemeColor } from "@/lib/colors";
import { createLogger } from "@/lib/logger";
import { useCloudSyncOnForeground } from "@/hooks/useCloudSyncOnForeground";
import { hasPin } from "@/services/secure-pin.service";
import { useSettingsStore } from "@/store/useSettingsStore";
import migrations from "@/drizzle/migrations";
import "@/global.css";
import { QuickInsertBridge } from "@/components/notification/quick-insert-bridge";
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
  const setIsAppLocked = useSettingsStore((s) => s.setIsAppLocked);
  const setIsAppLockResolved = useSettingsStore((s) => s.setIsAppLockResolved);
  const [isLocked, setIsLocked] = useState(false);
  const [isLockResolved, setIsLockResolved] = useState(false);
  const coldStartCheckedRef = useRef(false);
  const prevStateRef = useRef<AppStateStatus>(AppState.currentState);

  // Mirror the gate's local lock state into the settings store so
  // the cloud sync trigger (mounted in RootLayout, outside this
  // gate) can refuse to sync before unlock without duplicating the
  // lock logic. The store fields are transient: they reset to
  // unresolved on every launch and only this gate resolves them.
  useEffect(() => {
    setIsAppLocked(isLocked);
    setIsAppLockResolved(isLockResolved);
  }, [isLocked, isLockResolved, setIsAppLocked, setIsAppLockResolved]);

  // Migration + cold start: run once after settings store hydrates so enabling lock in Settings won't immediately lock
  useEffect(() => {
    if (Platform.OS === "web") {
      // Web has no lock gate to wait for; resolving immediately keeps
      // lock-gated consumers (cloud sync) from parking forever there.
      setIsLockResolved(true);
      return;
    }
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
          setIsLockResolved(true);
          return;
        }
        if (isEnabled && exists) {
          setIsLocked(true);
        } else {
          setIsLocked(false);
        }
        setIsLockResolved(true);
      } catch (err) {
        if (cancelled) return;
        coldStartCheckedRef.current = true;
        appLockLogger.warn("SecureStore unavailable — auto-disable app lock", {
          err,
          cause: err,
        });
        if (isEnabled) setIsAppLockEnabled(false);
        setIsLocked(false);
        setIsLockResolved(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasHydrated, isEnabled, setIsAppLockEnabled]);

  // Fallback: never leave the gate unresolved forever (e.g. settings hydration
  // stalls). Mirrors the RootLayout splash fallback; after this the previous
  // visible-app behavior applies instead of a permanent blank screen.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!coldStartCheckedRef.current) {
        setIsLockResolved(true);
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  // Background → active locks again if enabled + has PIN (ignores inactive → active from OS biometric dialogs)
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", async (next) => {
      const prev = prevStateRef.current;
      prevStateRef.current = next;
      // Clear resolved SYNCHRONOUSLY on backgrounding, before any
      // async work: the mirrored "resolved + unlocked" state must
      // go stale the moment the app leaves foreground, regardless
      // of AppState listener registration order, or a foreground
      // sync trigger could read it before this gate's async PIN
      // recheck below has a chance to re-lock.
      if (next === "background") {
        setIsAppLockResolved(false);
      }
      if (prev === "background" && next === "active") {
        if (!isEnabled) {
          // No recheck to run, but resolved was cleared above —
          // restore it directly (local isLockResolved never changed,
          // so the mirror effect would not rerun to restore it).
          setIsAppLockResolved(true);
        } else {
          // Lock synchronously before the async PIN recheck so the main UI
          // never flashes on resume; the recheck below only unlocks again on
          // the no-PIN edge (cold start already disables lock in that case).
          setIsLocked(true);
          try {
            const exists = await hasPin();
            if (!exists) setIsLocked(false);
            // Direct store write on every settle path: on the
            // no-PIN path local state does not change, so the
            // mirror effect alone would leave resolved=false.
            setIsAppLockResolved(true);
          } catch (err) {
            appLockLogger.warn("Failed to check PIN on app active", { err, cause: err });
            setIsLocked(false);
            setIsAppLockResolved(true);
          }
        }
      }
    });
    return () => sub.remove();
  }, [isEnabled, setIsAppLockResolved]);

  const handleUnlock = useCallback(() => {
    setIsLocked(false);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <QuickInsertBridge />
      {/* Hold children until the cold-start lock check resolves, otherwise the
          main UI flashes before AppLockScreen overlays it. */}
      {isLockResolved ? children : <View style={{ flex: 1 }} />}
      {isLocked && <AppLockScreen onUnlock={handleUnlock} />}
    </View>
  );
}

function RootStack() {
  const backgroundColor = useThemeColor("--background");

  // Navigator card background defaults to white and shows through during
  // transitions; paint it with the theme background.
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        gestureEnabled: true,
        contentStyle: { backgroundColor },
      }}
    >
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="wallets"
        options={{
          animation: "slide_from_right",
          gestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="categories"
        options={{
          animation: "slide_from_right",
          gestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="quick-insert"
        options={{
          animation: "slide_from_right",
          gestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="backup-restore"
        options={{
          animation: "slide_from_right",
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

  // Cloud sync trigger, mounted before every early return below so
  // the hook (and its AppState listener) stays mounted for the whole
  // session regardless of which branch renders. It self-guards on
  // store hydration and the app-lock state mirrored by AppLockGate,
  // so an attempt fired before the gate mounts parks as pending and
  // flushes once the lock resolves/unlocks.
  useCloudSyncOnForeground();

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
              <RootStack />
            </AppLockGate>
          </SafeArea>
        </ThemeProvider>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
