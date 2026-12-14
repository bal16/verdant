import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

const CATEGORY_ICONS: IoniconsIconName[] = [
  "fast-food-outline",
  "restaurant-outline",
  "cafe-outline",
  "car-outline",
  "bus-outline",
  "game-controller-outline",
  "film-outline",
  "receipt-outline",
  "flash-outline",
  "cart-outline",
  "bag-handle-outline",
  "home-outline",
  "medkit-outline",
  "fitness-outline",
  "school-outline",
  "airplane-outline",
  "shirt-outline",
  "paw-outline",
  "cash-outline",
  "trending-up-outline",
  "gift-outline",
  "briefcase-outline",
  "laptop-outline",
  "ellipsis-horizontal-circle-outline",
];

const CATEGORY_COLORS: string[] = [
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#22C55E",
  "#10B981",
  "#14B8A6",
  "#3B82F6",
  "#6366F1",
  "#8B5CF6",
  "#EC4899",
  "#F43F5E",
  "#6B7280",
];

export interface CategoryEditModalProps {
  visible: boolean;
  type: "expense" | "income";
  onClose: () => void;
  onSave: (data: { name: string; type: "expense" | "income"; icon: string; color: string }) => void;
}

export const CategoryEditModal = ({ visible, type, onClose, onSave }: CategoryEditModalProps) => {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");
  const mutedColor = useThemeColor("--muted-foreground");

  const [name, setName] = useState("");
  const [icon, setIcon] = useState<IoniconsIconName>("cart-outline");
  const [color, setColor] = useState<string>("#EF4444");
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName("");
    setIcon(type === "income" ? "cash-outline" : "cart-outline");
    setColor(type === "income" ? "#22C55E" : "#EF4444");
    setNameError(null);
  }, [visible, type]);

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t("onboarding_category_name"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSave({
      name: trimmedName,
      type,
      icon,
      color,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 items-center justify-center bg-black/60 px-4"
      >
        <View className="w-full max-w-md max-h-[85%] rounded-2xl border border-border bg-card overflow-hidden">
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-4 border-b border-border">
            <View className="flex-row items-center gap-2.5">
              <View
                className="w-8 h-8 rounded-lg items-center justify-center"
                style={{ backgroundColor: `${color}22` }}
              >
                <Ionicons name={icon} size={18} color={color} />
              </View>
              <View>
                <Text variant="h4" className="font-bold">
                  {t("onboarding_add_category")}
                </Text>
                <Text variant="small" className="text-xs text-muted-foreground">
                  {type === "income" ? t("income") : t("expense")}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="p-2.5 rounded-full active:bg-muted"
            >
              <Ionicons name="close" size={22} color={foregroundColor} />
            </Pressable>
          </View>

          <ScrollView
            className="px-5 py-4"
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View className="gap-5 pb-2">
              {/* Category Name */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_category_name")}
                </Text>
                <Input
                  value={name}
                  onChangeText={(val) => {
                    setName(val);
                    if (nameError && val.trim().length > 0) setNameError(null);
                  }}
                  placeholder={t("onboarding_category_name")}
                  maxLength={40}
                  autoFocus
                  className="bg-background border-border"
                />
                {nameError ? (
                  <Text variant="small" className="text-xs text-destructive">
                    {nameError}
                  </Text>
                ) : null}
              </View>

              {/* Color Palette Picker */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_category_color")}
                </Text>
                <View className="flex-row flex-wrap gap-3">
                  {CATEGORY_COLORS.map((hex) => {
                    const selected = color === hex;
                    return (
                      <Pressable
                        key={hex}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setColor(hex);
                        }}
                        accessibilityRole="button"
                        className="w-9 h-9 rounded-full items-center justify-center"
                        style={{
                          backgroundColor: hex,
                          borderWidth: selected ? 3 : 0,
                          borderColor: foregroundColor,
                        }}
                      >
                        {selected ? <Ionicons name="checkmark" size={16} color="#ffffff" /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Icon Picker */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_wallet_icon")}
                </Text>
                <View className="flex-row flex-wrap gap-2.5">
                  {CATEGORY_ICONS.map((iconName) => {
                    const selected = icon === iconName;
                    return (
                      <Pressable
                        key={iconName}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setIcon(iconName);
                        }}
                        accessibilityRole="button"
                        className={`w-11 h-11 rounded-xl items-center justify-center border ${
                          selected ? "" : "bg-background border-border active:bg-muted"
                        }`}
                        style={
                          selected
                            ? { backgroundColor: `${color}22`, borderColor: color }
                            : undefined
                        }
                      >
                        <Ionicons name={iconName} size={20} color={selected ? color : mutedColor} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Actions */}
          <View className="flex-row gap-3 px-5 py-4 border-t border-border">
            <Button variant="outline" className="flex-1" onPress={onClose}>
              {t("cancel")}
            </Button>
            <Button className="flex-1" onPress={handleSave}>
              {t("save")}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
