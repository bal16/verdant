import { Pressable, View } from "react-native";
import { Separator } from "../ui/separator";
import { Text } from "../ui/text";

export const RecordsSection = () => {
  const records = [
    { label: "Save Records", value: "" },
    { label: "Load Records", value: "" },
  ];

  return (
    <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-white/5 bg-card">
      {records.map((item, i, arr) => (
        <View key={item.label}>
          <SectionItem label={item.label} value={item.value} />
          {i < arr.length - 1 && <Separator />}
        </View>
      ))}
    </View>
  );
};

const SectionItem = ({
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
