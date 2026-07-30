import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { useTransactionStore } from "@/store/useTransactionStore";
import {
  Ionicons,
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { PortalHost } from "@rn-primitives/portal";
import * as Haptics from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

const TabsLayout = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const editingTransaction = useTransactionStore((state) => state.editingTransaction);

  useEffect(() => {
    if (editingTransaction) {
      router.push("/add-transaction");
    }
  }, [editingTransaction, router]);

  const primaryColor = useThemeColor("--primary");
  const backgroundColor = useThemeColor("--background");
  const borderColor = useThemeColor("--border");
  const textMutedColor = useThemeColor("--muted-foreground");

  const tabs: {
    name: string;
    title: string;
    icon: IoniconsIconName;
    icon_focused?: IoniconsIconName;
  }[] = [
      {
        name: "dashboard",
        title: t('tab_dashboard'),
        icon: "home-outline",
        icon_focused: "home",
      },
      {
        name: "transactions",
        title: t('tab_transactions'),
        icon: "list-outline",
        icon_focused: "list",
      },
      { name: "quick-add", title: "Quick Add", icon: "add-circle" },
      {
        name: "analytics",
        title: t('tab_analytics'),
        icon: "analytics-outline",
        icon_focused: "analytics",
      },
      {
        name: "settings",
        title: t('tab_settings'),
        icon: "settings-outline",
        icon_focused: "settings",
      },
    ];

  return (
    <>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: primaryColor,
          tabBarInactiveTintColor: textMutedColor,
          tabBarLabel({ color, children }) {
            if (children === "Quick Add") return null;
            return (
              <Text className="text-xs" style={{ color }}>
                {children}
              </Text>
            );
          },
          headerShown: false,
          tabBarStyle: {
            overflow: "visible",
            backgroundColor,
            height: 70,
            borderTopColor: borderColor,
          },
        }}
      >
        {tabs.map((tab) => {
          return (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              listeners={
                tab.name === "quick-add"
                  ? {
                    tabPress: (e) => {
                      e.preventDefault();
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/add-transaction");
                    },
                  }
                  : undefined
              }
              options={{
                title: tab.title,
                tabBarIcon: ({ color, size, focused }) =>
                  tab.name === "quick-add" ? (
                    <View className="absolute items-center justify-center size-[3.5rem] bottom-2 bg-primary rounded-full shadow-lg">
                      <Ionicons
                        name="add"
                        size={size * 1.5}
                        color="#ffffff"
                      />
                    </View>
                  ) : (
                    <Ionicons
                      name={focused ? tab.icon_focused || tab.icon : tab.icon}
                      size={size}
                      color={color}
                    />
                  ),
              }}
            />
          );
        })}
      </Tabs>

      <PortalHost />
    </>
  );
};

export default TabsLayout;
