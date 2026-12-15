import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { CategorySheet } from "@/components/settings/category-sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import type { Category } from "@/services/category.service";
import { useCategoryStore } from "@/store/useCategoryStore";

export default function CategoriesScreen() {
  const { t } = useTranslation();
  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);
  const setEditingCategory = useCategoryStore((state) => state.setEditingCategory);
  const categoryError = useCategoryStore((state) => state.error);
  const sheetRef = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const foregroundColor = useThemeColor("--foreground");
  const mutedColor = useThemeColor("--muted-foreground");

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleAddCategory = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingCategory(null);
    sheetRef.current?.present();
  };

  const renderCategoryRow = (category: Category, index: number, listLength: number) => (
    <ListRow
      key={category.id}
      icon={(category.icon as IoniconsIconName) || "pricetag-outline"}
      iconColor={category.color || foregroundColor}
      title={category.name}
      subtitle={t(category.type)}
      trailing={<Ionicons name="chevron-forward" size={18} color={mutedColor} />}
      onPress={() => {
        Haptics.selectionAsync();
        setEditingCategory(category);
        sheetRef.current?.present();
      }}
      accessibilityLabel={category.name}
      isLast={index === listLength - 1}
    />
  );

  const expenseCategories = categories.filter((category) => category.type === "expense");
  const incomeCategories = categories.filter((category) => category.type === "income");

  return (
    <View className="flex-1 bg-background pt-2">
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="p-2.5 -ml-2.5 rounded-full active:bg-muted"
          >
            <Ionicons name="arrow-back" size={24} color={foregroundColor} />
          </Pressable>
          <Text variant="h3" className="font-bold">
            {t("manage_categories")}
          </Text>
        </View>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11 shrink-0"
          accessibilityLabel="Add category"
          icon={<Ionicons name="add" size={20} color={foregroundColor} />}
          onPress={handleAddCategory}
        >
          {t("new_category")}
        </Button>
      </View>

      <ScrollView
        className="flex-1 pt-2"
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
      >
        {categoryError ? (
          <View className="mt-10 items-center gap-3 px-4">
            <Text className="text-center text-destructive">{t("error_load_categories")}</Text>
            <Button variant="outline" onPress={fetchCategories}>
              {t("onboarding_retry")}
            </Button>
          </View>
        ) : (
          <>
            <Text className="mb-1 px-4 text-sm font-semibold text-muted-foreground">
              {t("expense")} ({expenseCategories.length})
            </Text>
            <View className="mb-6">
              {expenseCategories.map((category, index) =>
                renderCategoryRow(category, index, expenseCategories.length),
              )}
            </View>
            <Text className="mb-1 px-4 text-sm font-semibold text-muted-foreground">
              {t("income")} ({incomeCategories.length})
            </Text>
            <View>
              {incomeCategories.map((category, index) =>
                renderCategoryRow(category, index, incomeCategories.length),
              )}
            </View>
            {categories.length === 0 ? (
              <EmptyState
                icon="pricetag-outline"
                title={t("no_categories_found")}
                actionLabel={t("new_category")}
                onAction={handleAddCategory}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      <CategorySheet ref={sheetRef} />
    </View>
  );
}
