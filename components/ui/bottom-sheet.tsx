import { cn } from "@/lib/utils";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import React, { forwardRef, useCallback } from "react";
import { View } from "react-native";
import { useTheme } from "./theme-provider";

export interface BottomSheetProps {
  className?: string;
  children: React.ReactNode;
  snapPoints?: (string | number)[];
}

export const BottomSheet = forwardRef<BottomSheetModal, BottomSheetProps>(
  ({ className, children, snapPoints = ["25%", "50%"], ...props }, ref) => {
    const { resolvedTheme } = useTheme();
    const dark = resolvedTheme === "dark";

    const cardBackgroundColor = dark ? "hsl(240 10% 3.9%)" : "hsl(0 0% 100%)"; // --card
    const handleColor = dark ? "hsl(240 5% 64.9%)" : "hsl(240 3.8% 46.1%)"; // --muted-foreground

    const renderBackdrop = useCallback(
      (backdropProps: React.ComponentProps<typeof BottomSheetBackdrop>) => (
        <BottomSheetBackdrop
          {...backdropProps}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
          opacity={0.5}
        />
      ),
      [],
    );

    return (
      <BottomSheetModal
        ref={ref}
        snapPoints={snapPoints}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: cardBackgroundColor }}
        handleIndicatorStyle={{ backgroundColor: handleColor }}
        {...props}
      >
        <BottomSheetView>
          <View className={cn("p-4", className, dark && "dark")}>
            {children}
          </View>
        </BottomSheetView>
      </BottomSheetModal>
    );
  },
);

BottomSheet.displayName = "BottomSheet";
