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
import { Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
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
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="wallets" options={{ presentation: "modal" }} />
              <Stack.Screen name="add-transaction" options={{ presentation: "modal" }} />
            </Stack>
          </SafeArea>
        </ThemeProvider>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}
