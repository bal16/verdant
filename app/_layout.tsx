import { SafeArea } from "@/components/ui/safe-area";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { db, expoDb } from "@/db/client";
import { seedDatabase } from "@/db/seed";
import "@/lib/i18n";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { useMigrations } from "drizzle-orm/expo-sqlite/migrator";
import { useDrizzleStudio } from "expo-drizzle-studio-plugin";
import { SplashScreen, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Platform, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AppLockScreen } from "@/components/app-lock/app-lock-screen";
import { hasPin } from "@/services/secure-pin";
import { useSettingsStore } from "@/store/useSettingsStore";
import migrations from "../drizzle/migrations";
import "../global.css";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";

// Mencegah SplashScreen menutup otomatis secara prematur
SplashScreen.preventAutoHideAsync();

function AppLockGate({ children }: { children: React.ReactNode }) {
  const isEnabled = useSettingsStore((s) => s.isAppLockEnabled);
  const setIsAppLockEnabled = useSettingsStore((s) => s.setIsAppLockEnabled);
  const [isLocked, setIsLocked] = useState(false);

  // Migration + cold start: if enabled but no PIN, disable; if enabled + has PIN, lock
  useEffect(() => {
    if (Platform.OS === "web") return;
    let mounted = true;
    (async () => {
      try {
        const exists = await hasPin();
        if (!mounted) return;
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
      } catch {
        // SecureStore unavailable → auto-disable on web/native failure
        if (mounted && isEnabled) setIsAppLockEnabled(false);
        if (mounted) setIsLocked(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [isEnabled, setIsAppLockEnabled]);

  // Background → active locks again if enabled + has PIN
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", async (next) => {
      if (next === "active" && isEnabled) {
        try {
          const exists = await hasPin();
          if (exists) setIsLocked(true);
        } catch {
          // ignore
        }
      }
    });
    return () => sub.remove();
  }, [isEnabled]);

  if (isLocked) {
    return (
      <View style={{ flex: 1 }}>
        {children}
        <AppLockScreen onUnlock={() => setIsLocked(false)} />
      </View>
    );
  }
  return <>{children}</>;
}

export default function RootLayout() {
  // @ts-expect-error
  const { success, error } = useMigrations(db, migrations);
  const [isReady, setIsReady] = useState(false);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans: PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useDrizzleStudio(expoDb);

  useEffect(() => {
    async function initializeApp() {
      if (success) {
        try {
          await seedDatabase(db);
        } catch (e) {
          console.error("Gagal melakukan seeding database:", e);
        } finally {
          setIsReady(true);
          // Sembunyikan splash screen hanya ketika migrasi dan seeding selesai
          await SplashScreen.hideAsync();
        }
      }
    }

    initializeApp();
  }, [success]);

  // Sembunyikan splash screen jika terjadi error migrasi
  useEffect(() => {
    if (error) {
      SplashScreen.hideAsync();
    }
  }, [error]);

  // Jika terjadi error pada migrasi database
  if (error) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <BottomSheetModalProvider>
          <ThemeProvider defaultTheme="system">
            <SafeArea variant="default">
              <View
                style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}
              >
                <Text style={{ color: "red", fontSize: 18, marginBottom: 10 }}>
                  Database Migration Error
                </Text>
                <Text>{error.message}</Text>
              </View>
            </SafeArea>
          </ThemeProvider>
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    );
  }

  // Jika database belum siap, biarkan SplashScreen Native yang tampil (menghindari merender UI prematur)
  if (!success || !isReady || !fontsLoaded) {
    return null;
  }

  // Render utama setelah semuanya siap
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <BottomSheetModalProvider>
        <ThemeProvider defaultTheme="system">
          <SafeArea variant="default">
            <AppLockGate>
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="wallets" options={{ presentation: "modal" }} />
                <Stack.Screen name="add-transaction" options={{ presentation: "modal" }} />
              </Stack>
            </AppLockGate>
          </SafeArea>
        </ThemeProvider>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
