import { Pressable, View } from "react-native";
import { Separator } from "../ui/separator";
import { Switch } from "../ui/switch";
import { Text } from "../ui/text";
import { useTheme } from "../ui/theme-provider";

const DarkModeToggle = () => {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <View className="flex-row items-center justify-between px-4 py-2">
      <View className="flex-1">
        <Text variant="p" className="font-medium">
          Dark Mode
        </Text>
        <Text variant="small" className="text-muted-foreground mt-0.5">
          Switch to dark theme
        </Text>
      </View>
      <Switch
        value={resolvedTheme === "dark"}
        onValueChange={toggleTheme}
        accessibilityRole="switch"
      />
    </View>
  );
};

export const PreferencesSection = () => {
  const preferences = [
    { label: "Language", value: "English" },
    { label: "Base Currency", value: "IDR" },
  ];

  return (
    <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
      <DarkModeToggle />
      <Separator />
      {preferences.map((item, i, arr) => (
        <View key={item.label}>
          <PreferenceItem label={item.label} value={item.value} />
          {i < arr.length - 1 && <Separator />}
        </View>
      ))}
    </View>
  );
};

const PreferenceItem = ({
  label,
  value,
  onPress = () => {},
}: {
  label: string;
  value?: string;
  onPress?: () => void;
}) => {
  return (
    <Pressable
      className="flex-row items-center justify-between px-4 py-4"
      accessibilityRole="button"
      accessible={true}
      onPress={onPress}
    >
      <Text variant="p" className="flex-1 font-medium">
        {label}
      </Text>
      <View className="flex-row items-center gap-1.5">
        {value && (
          <Text variant="small" className="text-muted-foreground">
            {value}
          </Text>
        )}
        <Text className="text-base leading-none text-muted-foreground">›</Text>
      </View>
    </Pressable>
  );
};
