import { BottomSheetModal, BottomSheetScrollView, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, useWindowDimensions, View } from "react-native";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { useCategoryStore } from "@/store/useCategoryStore";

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

const CATEGORY_COLORS = [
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

export const CategorySheet = forwardRef<BottomSheetModal>((_, ref) => {
  const { t } = useTranslation();
  const { dismiss } = useBottomSheetModal();
  const sheetRef = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => sheetRef.current as BottomSheetModal);
  useBottomSheetBackHandler(sheetRef);
  const { height: windowHeight } = useWindowDimensions();
  const maxDynamicContentSize = Math.floor(windowHeight * 0.85);

  const editingCategory = useCategoryStore((state) => state.editingCategory);
  const setEditingCategory = useCategoryStore((state) => state.setEditingCategory);
  const categories = useCategoryStore((state) => state.categories);
  const createCategory = useCategoryStore((state) => state.createCategory);
  const updateCategory = useCategoryStore((state) => state.updateCategory);
  const deleteCategory = useCategoryStore((state) => state.deleteCategory);

  const foregroundColor = useThemeColor("--foreground");
  const mutedColor = useThemeColor("--muted-foreground");

  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [icon, setIcon] = useState<string>("cart-outline");
  const [color, setColor] = useState<string>("#EF4444");
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);

  useEffect(() => {
    if (editingCategory) {
      setName(editingCategory.name);
      setType(editingCategory.type);
      setIcon(editingCategory.icon || "cart-outline");
      setColor(editingCategory.color || "#EF4444");
    } else {
      setName("");
      setType("expense");
      setIcon("cart-outline");
      setColor("#EF4444");
    }
    setNameError(null);
    setFormError("");
  }, [editingCategory]);

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t("onboarding_category_name"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    try {
      if (editingCategory) {
        updateCategory(editingCategory.id, { name: trimmedName, type, icon, color });
      } else {
        createCategory({ name: trimmedName, type, icon, color });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      dismiss();
    } catch {
      setFormError(t("save_category_failed"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleDeletePress = () => {
    if (!editingCategory) return;
    const sameTypeCount = categories.filter((c) => c.type === editingCategory.type).length;
    if (sameTypeCount <= 1) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(t("onboarding_categories_title"), t("onboarding_min_categories_error"));
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setDeleteAlertOpen(true);
  };

  const handleDelete = () => {
    if (!editingCategory) return;
    try {
      deleteCategory(editingCategory.id);
      setDeleteAlertOpen(false);
      dismiss();
    } catch {
      setDeleteAlertOpen(false);
      setFormError(t("category_in_use"));
    }
  };

  return (
    <>
      <BottomSheet
        ref={sheetRef}
        snapPoints={["85%"]}
        maxDynamicContentSize={maxDynamicContentSize}
        keyboardBehavior="extend"
        onDismiss={() => setEditingCategory(null)}
      >
        <BottomSheetScrollView className="flex-1 px-4 py-4" keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center justify-between pt-2 pb-3">
            <Text variant="h3" className="font-semibold">
              {editingCategory ? t("edit_category") : t("new_category")}
            </Text>
            <View className="flex-row items-center space-x-2">
              {editingCategory && (
                <Pressable
                  onPress={handleDeletePress}
                  accessibilityRole="button"
                  accessibilityLabel={t("delete")}
                  className="p-2.5 rounded-full active:bg-destructive/10 active:scale-[0.95]"
                >
                  <Text className="text-destructive">
                    <Ionicons name="trash-outline" size={24} color="currentColor" />
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  dismiss();
                }}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="p-2.5 rounded-full active:bg-muted active:scale-[0.95]"
              >
                <Ionicons name="close" size={24} color={foregroundColor} />
              </Pressable>
            </View>
          </View>

          {formError ? (
            <View className="p-3 mb-4 border rounded-lg bg-destructive/10 border-destructive/20">
              <Text className="text-sm font-medium text-destructive">{formError}</Text>
            </View>
          ) : null}

          <View className="gap-5 pb-8">
            <View className="gap-2">
              <Text className="text-sm font-medium">{t("onboarding_category_name")}</Text>
              <Input
                value={name}
                onChangeText={(val) => {
                  setName(val);
                  if (nameError && val.trim().length > 0) setNameError(null);
                }}
                accessibilityLabel={t("onboarding_category_name")}
                placeholder={t("onboarding_category_name")}
                maxLength={40}
                className="bg-background border-border"
              />
              {nameError ? <Text className="text-xs text-destructive">{nameError}</Text> : null}
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium">{t("wallet_type")}</Text>
              <View className="flex-row gap-2">
                {(["expense", "income"] as const).map((option) => {
                  const selected = type === option;
                  return (
                    <Pressable
                      key={option}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setType(option);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      className={cn(
                        "flex-1 min-h-11 items-center justify-center px-2 rounded-xl border",
                        selected
                          ? "bg-primary/15 border-primary"
                          : "bg-background border-border active:bg-muted",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-sm font-semibold",
                          selected ? "text-primary" : "text-muted-foreground",
                        )}
                      >
                        {t(option)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium">{t("onboarding_wallet_icon")}</Text>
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
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={iconName}
                      className={cn(
                        "w-12 h-12 rounded-xl items-center justify-center border",
                        selected
                          ? "bg-primary/15 border-primary"
                          : "bg-background border-border active:bg-muted",
                      )}
                    >
                      <Ionicons name={iconName} size={22} color={selected ? color : mutedColor} />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium">{t("onboarding_category_color")}</Text>
              <View className="flex-row flex-wrap gap-2.5">
                {CATEGORY_COLORS.map((swatch) => {
                  const selected = color === swatch;
                  return (
                    <Pressable
                      key={swatch}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setColor(swatch);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={swatch}
                      className="w-10 h-10 rounded-full items-center justify-center"
                      style={{
                        backgroundColor: swatch,
                        borderWidth: selected ? 3 : 0,
                        borderColor: foregroundColor,
                      }}
                    >
                      {selected ? <Ionicons name="checkmark" size={18} color="#ffffff" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
          <View className="border-t border-border bg-card py-4">
            <Button
              size="lg"
              className="w-full h-14"
              textClassName="text-lg font-semibold text-primary-foreground"
              onPress={handleSave}
            >
              {editingCategory ? t("update_category") : t("create_category")}
            </Button>
          </View>
        </BottomSheetScrollView>
      </BottomSheet>

      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete_category_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("delete_category_message")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteAlertOpen(false)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDelete} className="bg-destructive">
              <Text className="font-medium text-destructive-foreground">{t("delete")}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});

CategorySheet.displayName = "CategorySheet";
