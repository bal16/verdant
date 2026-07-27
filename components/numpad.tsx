import Ionicons from "@react-native-vector-icons/ionicons";
import { Pressable, View } from "react-native";
import { Text } from "./ui/text";

type NumpadProps = {
  name: string;
  onPress: (name: string) => void;
  onLongPress?: () => void;
};

export const numpadKeys = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "00",
  "0",
  "backspace",
];

export const Numpad = ({ name, onPress, onLongPress }: NumpadProps) => {
  return (
    <View className="items-center justify-center w-[31%] h-16 m-1 bg-yellow-500 rounded-lg active:bg-muted">
      <Pressable
        onPress={() => onPress(name)}
        onLongPress={onLongPress}
        className="items-center justify-center w-full h-16 rounded-lg bg-card active:bg-muted"
      >
        {name === "backspace" ? (
          <Text>
            <Ionicons name="backspace-outline" size={28} color="currentColor" />
          </Text>
        ) : (
          <Text className="text-3xl font-semibold text-foreground">{name}</Text>
        )}
      </Pressable>
    </View>
  );
};
