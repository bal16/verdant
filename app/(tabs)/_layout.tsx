import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import {
  Ionicons,
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { PortalHost } from "@rn-primitives/portal";
import { Tabs } from "expo-router";
// import { useState } from "react";
import { AddTransactionSheet } from "@/components/add-transaction-sheet";
import { useTransactionStore } from "@/store/useTransactionStore";
import { type BottomSheetModal } from "@gorhom/bottom-sheet";
import { useEffect, useRef } from "react";
import { View } from "react-native";

const TabsLayout = () => {
  // const [modalVisible, setModalVisible] = useState(false);
  // const { toggleBottomSheet } = useBottomSheetStore();
  const sheetRef = useRef<BottomSheetModal>(null);
  const editingTransaction = useTransactionStore((state) => state.editingTransaction);

  useEffect(() => {
    if (editingTransaction) {
      sheetRef.current?.present();
    }
  }, [editingTransaction]);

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
      title: "Dashboard",
      icon: "home-outline",
      icon_focused: "home",
    },
    {
      name: "analytics",
      title: "Analytics",
      icon: "analytics-outline",
      icon_focused: "analytics",
    },
    { name: "quick-add", title: "Quick Add", icon: "add-circle" },
    {
      name: "budgets",
      title: "Budgets",
      icon: "pie-chart-outline",
      icon_focused: "pie-chart",
    },
    {
      name: "settings",
      title: "Settings",
      icon: "settings-outline",
      icon_focused: "settings",
    },
    {
      name: "transactions",
      title: "Transactions",
      icon: "list-outline",
      icon_focused: "list",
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
                        sheetRef.current?.present();
                      },
                    }
                  : undefined
              }
              options={{
                title: tab.title,
                href: tab.name === "transactions" ? null : undefined,
                tabBarIcon: ({ color, size, focused }) =>
                  tab.name === "quick-add" ? (
                    <View className="absolute items-center justify-center overflow-visible size-[4.5rem] bottom-0.5  bg-background rounded-full">
                      <Ionicons
                        name={tab.icon}
                        size={size * 2.5}
                        color={primaryColor}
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

      <AddTransactionSheet ref={sheetRef} initialTransaction={editingTransaction} />

      <PortalHost />
    </>
  );
};

export default TabsLayout;
