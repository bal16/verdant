import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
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

  const renderCategoryRow = (category: Category) => (
    <Pressable
      key={category.id}
      accessibilityRole="button"
      accessibilityLabel={category.name}
      className="flex-row items-center justify-between p-4 border rounded-2xl border-border bg-card active:scale-[0.98] active:bg-muted"
      onPress={() => {
        Haptics.selectionAsync();
        setEditingCategory(category);
        sheetRef.current?.present();
      }}
    >
      <View className="flex-row items-center gap-4 flex-1 mr-3">
        <View
          className="items-center justify-center w-12 h-12 rounded-xl"
          style={{ backgroundColor: `${category.color}22` }}
        >
          <Ionicons
            name={(category.icon as IoniconsIconName) || "pricetag-outline"}
            size={24}
            color={category.color}
          />
        </View>
        <View className="flex-1">
          <Text variant="p" className="font-semibold text-lg" numberOfLines={1}>
            {category.name}
          </Text>
          <Text variant="small" className="text-muted-foreground">
            {t(category.type)}
          </Text>
        </View>
      </View>
      <Ionicons name="create-outline" size={18} color={mutedColor} />
    </Pressable>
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
          size="icon"
          className="h-11 w-11"
          accessibilityLabel="Add category"
          icon={<Ionicons name="add" size={24} color={foregroundColor} />}
          onPress={handleAddCategory}
        />
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 24 }}>
        {categoryError ? (
          <View className="mt-10 items-center gap-3">
            <Text className="text-center text-destructive">{t("error_load_categories")}</Text>
            <Button variant="outline" onPress={fetchCategories}>
              {t("onboarding_retry")}
            </Button>
          </View>
        ) : (
          <>
            <Text className="mb-3 text-sm font-semibold text-muted-foreground">
              {t("expense")} ({expenseCategories.length})
            </Text>
            <View className="gap-3 mb-6">{expenseCategories.map(renderCategoryRow)}</View>
            <Text className="mb-3 text-sm font-semibold text-muted-foreground">
              {t("income")} ({incomeCategories.length})
            </Text>
            <View className="gap-3">{incomeCategories.map(renderCategoryRow)}</View>
            {categories.length === 0 ? (
              <Text className="text-center text-muted-foreground mt-10">
                {t("no_categories_found")}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>

      <CategorySheet ref={sheetRef} />
    </View>
  );
}
