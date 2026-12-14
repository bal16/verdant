import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { CategoryEditModal } from "@/components/onboarding/category-edit-modal";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import type { OnboardingCategory } from "@/services/onboarding.service";

export interface StepCategoriesProps {
  categories: OnboardingCategory[];
  onAddCategory: (data: {
    name: string;
    type: "expense" | "income";
    icon: string;
    color: string;
  }) => void;
  onDeleteCategory: (tempId: string) => void;
}

export const StepCategories = ({
  categories,
  onAddCategory,
  onDeleteCategory,
}: StepCategoriesProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
  const destructiveColor = useThemeColor("--destructive");

  const [activeTab, setActiveTab] = useState<"expense" | "income">("expense");
  const [modalVisible, setModalVisible] = useState(false);

  const expenseCategories = categories.filter((c) => c.type === "expense");
  const incomeCategories = categories.filter((c) => c.type === "income");
  const visibleCategories = activeTab === "expense" ? expenseCategories : incomeCategories;

  const handleSwitchTab = (tab: "expense" | "income") => {
    if (tab === activeTab) return;
    Haptics.selectionAsync();
    setActiveTab(tab);
  };

  const handleDelete = (tempId: string) => {
    if (visibleCategories.length <= 1) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(t("onboarding_categories_title"), t("onboarding_min_categories_error"));
      return;
    }
    Haptics.selectionAsync();
    onDeleteCategory(tempId);
  };

  const handleSaveCategory = (data: {
    name: string;
    type: "expense" | "income";
    icon: string;
    color: string;
  }) => {
    onAddCategory(data);
    setModalVisible(false);
  };

  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View className="mb-5">
          <Text variant="h2" className="font-bold mb-1.5">
            {t("onboarding_categories_title")}
          </Text>
          <Text variant="muted" className="leading-6">
            {t("onboarding_categories_subtitle")}
          </Text>
        </View>

        {/* Segmented Tabs */}
        <View className="flex-row p-1 mb-5 rounded-xl bg-muted/60 border border-border">
          <Pressable
            onPress={() => handleSwitchTab("expense")}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "expense" }}
            className={`flex-1 py-2.5 rounded-lg items-center justify-center ${
              activeTab === "expense" ? "bg-card border border-border" : ""
            }`}
          >
            <Text
              variant="small"
              className={
                activeTab === "expense" ? "font-semibold text-foreground" : "text-muted-foreground"
              }
            >
              {t("expense")} ({expenseCategories.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSwitchTab("income")}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "income" }}
            className={`flex-1 py-2.5 rounded-lg items-center justify-center ${
              activeTab === "income" ? "bg-card border border-border" : ""
            }`}
          >
            <Text
              variant="small"
              className={
                activeTab === "income" ? "font-semibold text-foreground" : "text-muted-foreground"
              }
            >
              {t("income")} ({incomeCategories.length})
            </Text>
          </Pressable>
        </View>

        {/* Category List */}
        <View className="gap-2.5 mb-5">
          {visibleCategories.map((cat) => (
            <View
              key={cat.tempId}
              className="flex-row items-center justify-between px-4 py-3.5 rounded-2xl border border-border bg-card"
            >
              <View className="flex-row items-center gap-3.5 flex-1 mr-2">
                <View
                  className="w-10 h-10 rounded-xl items-center justify-center"
                  style={{ backgroundColor: `${cat.color}22` }}
                >
                  <Ionicons
                    name={(cat.icon as IoniconsIconName) || "ellipsis-horizontal-circle-outline"}
                    size={20}
                    color={cat.color}
                  />
                </View>
                <Text variant="p" className="font-medium flex-1" numberOfLines={1}>
                  {cat.name}
                </Text>
              </View>

              <Pressable
                onPress={() => handleDelete(cat.tempId)}
                hitSlop={3}
                accessibilityRole="button"
                accessibilityLabel={t("delete")}
                className={`p-2.5 rounded-lg active:bg-destructive/15 ${
                  visibleCategories.length <= 1 ? "opacity-40" : ""
                }`}
              >
                <Ionicons name="trash-outline" size={18} color={destructiveColor} />
              </Pressable>
            </View>
          ))}
        </View>

        {/* Add Category Button */}
        <Button
          variant="outline"
          className="w-full rounded-2xl border-dashed"
          icon={<Ionicons name="add" size={20} color={primaryColor} />}
          textClassName="text-primary font-semibold"
          onPress={() => {
            Haptics.selectionAsync();
            setModalVisible(true);
          }}
        >
          {t("onboarding_add_category")}
        </Button>
      </ScrollView>

      <CategoryEditModal
        visible={modalVisible}
        type={activeTab}
        onClose={() => setModalVisible(false)}
        onSave={handleSaveCategory}
      />
    </>
  );
};
