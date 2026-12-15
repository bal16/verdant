import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Ionicons, type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { PortalHost } from "@rn-primitives/portal";
import * as Haptics from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { useTransactionStore } from "@/store/useTransactionStore";

interface TabConfig {
  icon: IoniconsIconName;
  iconFocused: IoniconsIconName;
}

const TAB_CONFIG: Record<string, TabConfig> = {
  dashboard: { icon: "home-outline", iconFocused: "home" },
  transactions: { icon: "list-outline", iconFocused: "list" },
  analytics: { icon: "analytics-outline", iconFocused: "analytics" },
  settings: { icon: "settings-outline", iconFocused: "settings" },
};

const TabBar = ({ state, descriptors, navigation, insets }: BottomTabBarProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const primaryColor = useThemeColor("--primary");
  const primaryForegroundColor = useThemeColor("--primary-foreground");
  const backgroundColor = useThemeColor("--background");
  const borderColor = useThemeColor("--border");
  const mutedColor = useThemeColor("--muted-foreground");

  const renderTab = (route: (typeof state.routes)[number], index: number) => {
    const descriptor = descriptors[route.key];
    const config = TAB_CONFIG[route.name];
    if (!config) return null;
    const title = descriptor.options.title ?? route.name;
    const isFocused = state.index === index;
    const tintColor = isFocused ? primaryColor : mutedColor;

    const onPress = () => {
      const event = navigation.emit({
        type: "tabPress",
        target: route.key,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        navigation.navigate(route.name, route.params);
      }
    };

    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={title}
        className="flex-1 items-center justify-center gap-1"
        style={{ minHeight: 56 }}
      >
        <Ionicons name={isFocused ? config.iconFocused : config.icon} size={24} color={tintColor} />
        <Text className="text-xs" style={{ color: tintColor }} numberOfLines={1}>
          {title}
        </Text>
      </Pressable>
    );
  };

  const handleQuickAdd = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/add-transaction");
  };

  const firstHalf = state.routes.slice(0, 2);
  const secondHalf = state.routes.slice(2);

  return (
    <View
      style={{
        flexDirection: "row",
        backgroundColor,
        borderTopWidth: 1,
        borderTopColor: borderColor,
        height: 70 + insets.bottom,
        paddingBottom: insets.bottom,
        paddingHorizontal: 8,
      }}
    >
      {firstHalf.map((route, index) => renderTab(route, index))}
      <View className="flex-1 items-center justify-center">
        <Pressable
          onPress={handleQuickAdd}
          accessibilityRole="button"
          accessibilityLabel={t("quick_add")}
          className="items-center justify-center rounded-full shadow-lg active:scale-95"
          style={{ backgroundColor: primaryColor, width: 56, height: 56, minHeight: 56 }}
        >
          <Ionicons name="add" size={28} color={primaryForegroundColor} />
        </Pressable>
      </View>
      {secondHalf.map((route, index) => renderTab(route, index + firstHalf.length))}
    </View>
  );
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const router = useRouter();
  const editingTransaction = useTransactionStore((state) => state.editingTransaction);

  useEffect(() => {
    if (editingTransaction) {
      router.push("/add-transaction");
    }
  }, [editingTransaction, router]);

  const tabs = [
    { name: "dashboard", title: t("tab_dashboard") },
    { name: "transactions", title: t("tab_transactions") },
    { name: "analytics", title: t("tab_analytics") },
    { name: "settings", title: t("tab_settings") },
  ];

  return (
    <>
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
        {tabs.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
        ))}
      </Tabs>

      <PortalHost />
    </>
  );
}
