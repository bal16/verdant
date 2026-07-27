import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/ui/theme-provider";
import React from "react";
import { Text, View } from "react-native";

const Transactions = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <View className="items-center justify-center flex-1 bg-background text-foreground">
      <Text className="text-foreground">
        This is <Text className="font-bold">transactions.tsx</Text> in the{" "}
        {theme} mode
      </Text>
      <Button onPress={toggleTheme}>Press me</Button>
    </View>
  );
};

export default Transactions;
