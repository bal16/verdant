import { BottomSheetModal, BottomSheetScrollView, useBottomSheetModal } from "@gorhom/bottom-sheet";
import { zodResolver } from "@hookform/resolvers/zod";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Pressable, View } from "react-native";
import { z } from "zod";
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
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { type CreateWalletInput, createWalletSchema } from "@/db/validation";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import {
  convertDisplayToIdr,
  convertIdrToDisplay,
  getSymbol,
  sanitizeCurrencyInput,
} from "@/lib/currency-utils";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useWalletStore } from "@/store/useWalletStore";

const walletFormSchema = createWalletSchema.extend({
  balance: z.number().finite(),
});

const ICONS: IoniconsIconName[] = [
  "wallet-outline",
  "cash-outline",
  "card-outline",
  "business-outline",
  "briefcase-outline",
  "phone-portrait-outline",
  "library-outline",
  "gift-outline",
  "server-outline",
  "apps-outline",
];

const WALLET_TYPES = [
  { label: "Cash", value: "cash" },
  { label: "Bank Account", value: "bank" },
  { label: "E-Wallet", value: "e-wallet" },
];

export const WalletSheet = forwardRef<BottomSheetModal>((props, ref) => {
  const { dismiss } = useBottomSheetModal();
  const sheetRef = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => sheetRef.current as BottomSheetModal);
  useBottomSheetBackHandler(sheetRef);
  const editingWallet = useWalletStore((state) => state.editingWallet);
  const setEditingWallet = useWalletStore((state) => state.setEditingWallet);
  const createWallet = useWalletStore((state) => state.createWallet);
  const updateWallet = useWalletStore((state) => state.updateWallet);
  const deleteWallet = useWalletStore((state) => state.deleteWallet);

  const displayCurrency = useSettingsStore((state) => state.displayCurrency);
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);

  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  const [deleteError, setDeleteError] = useState("");
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [balanceText, setBalanceText] = useState("");

  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CreateWalletInput>({
    resolver: zodResolver(walletFormSchema),
    defaultValues: {
      name: "",
      type: "cash",
      icon: "wallet-outline",
      balance: 0,
    },
  });

  useEffect(() => {
    if (editingWallet) {
      const displayBalance = convertIdrToDisplay(
        editingWallet.balance,
        displayCurrency,
        exchangeRate,
      );
      reset({
        name: editingWallet.name,
        type: editingWallet.type,
        icon: editingWallet.icon,
        balance: displayBalance,
      });
      setBalanceText(String(displayBalance));
    } else {
      reset({
        name: "",
        type: "cash",
        icon: "wallet-outline",
        balance: 0,
      });
      setBalanceText("");
    }
    setDeleteError("");
  }, [editingWallet, reset, displayCurrency, exchangeRate]);

  const onSubmit = (data: CreateWalletInput) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (editingWallet) {
      updateWallet(editingWallet.id, {
        name: data.name,
        type: data.type,
        icon: data.icon,
      });
    } else {
      let balanceInIdr: number;
      try {
        balanceInIdr = convertDisplayToIdr(data.balance, displayCurrency, exchangeRate);
      } catch (e) {
        setError("balance", {
          message: e instanceof Error ? e.message : "Invalid exchange rate",
        });
        return;
      }
      createWallet({
        ...data,
        balance: balanceInIdr,
      });
    }
    dismiss();
  };

  const handleDelete = () => {
    if (!editingWallet) return;
    try {
      deleteWallet(editingWallet.id);
      setDeleteAlertOpen(false);
      dismiss();
    } catch (e: any) {
      setDeleteError(e.message || "Failed to delete wallet.");
      setDeleteAlertOpen(false);
    }
  };

  return (
    <>
      <BottomSheet
        ref={sheetRef}
        keyboardBehavior="extend"
        snapPoints={["85%"]}
        enableDynamicSizing={false}
        onDismiss={() => {
          setEditingWallet(null);
          setBalanceText("");
          reset();
        }}
      >
        <View className="flex-row items-center justify-between px-4 pt-2 pb-3">
          <Text variant="h3" className="font-semibold">
            {editingWallet ? "Edit Wallet" : "New Wallet"}
          </Text>
          <View className="flex-row items-center space-x-2">
            {editingWallet && (
              <Pressable
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                  setDeleteAlertOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Delete wallet"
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
        <BottomSheetScrollView className="flex-1 px-4 py-4" keyboardShouldPersistTaps="handled">
          {deleteError ? (
            <View className="p-3 mb-4 border rounded-lg bg-destructive/10 border-destructive/20">
              <Text className="text-sm font-medium text-destructive">{deleteError}</Text>
            </View>
          ) : null}

          <View className="gap-5 pb-8 space-y-6">
            {/* Name Field */}
            <View className="gap-3">
              <Text className="text-sm font-medium">Name</Text>
              <Controller
                control={control}
                name="name"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    placeholder="e.g. Main Bank, Cash"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    className="w-full h-12 px-4 bg-background border-input"
                  />
                )}
              />
              {errors.name && (
                <Text className="text-xs text-destructive">{errors.name.message}</Text>
              )}
            </View>

            {/* Initial Balance Field */}
            <View className="gap-3">
              <Text className="text-sm font-medium">Balance</Text>
              <Controller
                control={control}
                name="balance"
                render={({ field: { onChange } }) => (
                  <Input
                    placeholder={displayCurrency === "IDR" ? "0" : "0.00"}
                    keyboardType="decimal-pad"
                    onChangeText={(val) => {
                      const sanitized = sanitizeCurrencyInput(val, displayCurrency);
                      setBalanceText(sanitized);
                      const parsed = Number.parseFloat(sanitized);
                      onChange(Number.isFinite(parsed) ? parsed : 0);
                    }}
                    value={balanceText}
                    editable={!editingWallet}
                    className={`w-full h-12 px-4 border-input ${editingWallet ? "bg-background opacity-50 text-muted-foreground" : "bg-background"}`}
                    leadingIcon={
                      <Text className="mr-2 text-muted-foreground">
                        {getSymbol(displayCurrency)}
                      </Text>
                    }
                  />
                )}
              />
              {editingWallet && (
                <Text className="mt-1 text-xs text-muted-foreground">
                  Balance cannot be edited after creation. Please create adjustment transactions
                  instead.
                </Text>
              )}
              {errors.balance && (
                <Text className="text-xs text-destructive">{errors.balance.message}</Text>
              )}
            </View>

            {/* Type Field */}
            <View className="z-50 gap-3">
              <Text className="text-sm font-medium">Type</Text>
              <Controller
                control={control}
                name="type"
                render={({ field: { onChange, value } }) => (
                  <Select
                    label="Wallet type"
                    value={value || "cash"}
                    onValueChange={onChange}
                    options={WALLET_TYPES}
                    className="w-full h-12 bg-background border-input"
                  />
                )}
              />
              {errors.type && (
                <Text className="text-xs text-destructive">{errors.type.message}</Text>
              )}
            </View>

            {/* Icon Field */}
            <View className="gap-3 -z-10">
              <Text className="mb-1 text-sm font-medium">Icon</Text>
              <Controller
                control={control}
                name="icon"
                render={({ field: { onChange, value } }) => (
                  <View className="flex-row flex-wrap gap-3">
                    {ICONS.map((iconName) => (
                      <Pressable
                        key={iconName}
                        onPress={() => {
                          Haptics.selectionAsync();
                          onChange(iconName);
                        }}
                        className={`items-center justify-center w-12 h-12 rounded-2xl border-2 active:scale-[0.95] ${
                          value === iconName
                            ? "bg-primary/15 border-primary"
                            : "bg-background border-transparent"
                        }`}
                      >
                        <Ionicons
                          name={iconName}
                          size={24}
                          color={value === iconName ? primaryColor : mutedColor}
                        />
                      </Pressable>
                    ))}
                  </View>
                )}
              />
              {errors.icon && (
                <Text className="text-xs text-destructive">{errors.icon.message}</Text>
              )}
            </View>
          </View>
        </BottomSheetScrollView>
        <View className="p-4 border-t border-border bg-card">
          <Button
            size="lg"
            className="w-full h-14"
            textClassName="text-lg font-semibold text-primary-foreground"
            onPress={handleSubmit(onSubmit)}
          >
            {editingWallet ? "Update Wallet" : "Create Wallet"}
          </Button>
        </View>
      </BottomSheet>

      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Wallet</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this wallet?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteAlertOpen(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onPress={handleDelete} className="bg-destructive">
              <Text className="font-medium text-destructive-foreground">Delete</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});

WalletSheet.displayName = "WalletSheet";
