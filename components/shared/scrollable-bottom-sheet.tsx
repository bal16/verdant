import {
  BottomSheetBackdrop,
  BottomSheetModal,
  type BottomSheetModalProps,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { forwardRef, useCallback, type ReactNode } from "react";
import { useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { useThemeColor } from "@/lib/colors";

export interface ScrollableBottomSheetProps
  extends Omit<BottomSheetModalProps, "children" | "ref" | "contentContainerStyle"> {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

// Direct BottomSheetModal with the scroll view as its only child. The AniUI
// BottomSheet wrapper puts a BottomSheetView around everything, and its
// height measurement fights the scrollable's content-size reports under
// dynamic sizing, so scrollable sheets size from this wrapper instead: the
// scroll content is the whole sheet body, measured in one place, capped at
// 85% of the screen height.
export const ScrollableBottomSheet = forwardRef<BottomSheetModal, ScrollableBottomSheetProps>(
  (
    {
      children,
      contentContainerStyle,
      snapPoints = ["85%"],
      maxDynamicContentSize,
      keyboardBehavior = "interactive",
      ...props
    },
    ref,
  ) => {
    const cardBackgroundColor = useThemeColor("--card");
    const handleColor = useThemeColor("--muted-foreground");
    const { height: windowHeight } = useWindowDimensions();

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
        maxDynamicContentSize={maxDynamicContentSize ?? Math.floor(windowHeight * 0.85)}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: cardBackgroundColor }}
        handleIndicatorStyle={{ backgroundColor: handleColor }}
        keyboardBehavior={keyboardBehavior}
        keyboardBlurBehavior="restore"
        {...props}
      >
        <BottomSheetScrollView
          style={{ flex: 1 }}
          contentContainerStyle={contentContainerStyle}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </BottomSheetScrollView>
      </BottomSheetModal>
    );
  },
);

ScrollableBottomSheet.displayName = "ScrollableBottomSheet";
