import { PreferencesSection } from "@/components/settings/preferences-section";
import { RecordsSection } from "@/components/settings/records-section";
import { SyncCard } from "@/components/settings/sync-card";
import { UserCard } from "@/components/settings/user-card";
import { Text } from "@/components/ui/text";
import { Pressable, ScrollView, View } from "react-native";

import { Link } from "expo-router";

export default function Settings() {
  return (
    <View className="flex-1 bg-background">
      <View className="px-6 pt-2 pb-6">
        <Text variant="h3" className="font-bold">
          Settings
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <UserCard />

        {/* Sync Card */}
        <SyncCard />

        {/* Configuration */}
        <SectionTitle title="Configuration" />
        <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
          <Link href="/wallets" asChild>
            <Pressable
              className="flex-row items-center justify-between px-4 py-4"
              accessibilityRole="button"
            >
              <Text className="flex-1 font-medium text-base">
                Manage Wallets
              </Text>
              <Text className="text-base leading-none text-muted-foreground">›</Text>
            </Pressable>
          </Link>
        </View>

        {/* Preferences */}
        <SectionTitle title="Preferences" />
        <PreferencesSection />

        {/* Records */}
        <SectionTitle title="Records" />
        <RecordsSection />

        {/* Danger Zone */}
        {/* <SectionTitle title="Danger Zone" /> */}
        <View className="mx-4 mb-8 overflow-hidden border rounded-2xl border-destructive/30 bg-card">
          <Pressable
            className="flex-row items-center justify-between px-4 py-4"
            accessibilityRole="button"
            accessible={true}
          >
            <Text className="flex-1 text-sm font-medium text-destructive">
              Delete Records
            </Text>
            <Text className="text-base leading-none text-destructive">›</Text>
          </Pressable>
        </View>

        {/* App Version */}
        <Text variant="small" className="text-center text-muted-foreground">
          Version 1.0.0
        </Text>
      </ScrollView>
    </View>
  );
}

const SectionTitle = ({ title }: { title: string }) => {
  return (
    <Text
      variant="small"
      className="px-6 mb-2 font-semibold tracking-widest uppercase text-muted-foreground"
    >
      {title}
    </Text>
  );
};
