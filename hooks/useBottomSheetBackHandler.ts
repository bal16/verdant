import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { type RefObject, useEffect } from "react";
import { BackHandler } from "react-native";

// Gorhom modals do not dismiss on Android hardware back by themselves, so the
// back navigation would run underneath a still-presented sheet. Dismiss the
// sheet only while its modal status is presented, minimized, minimizing, or
// animating (gorhom MODAL_STATUS values 1, 3, 4, and 5).
const PRESENTED_STATUSES = [1, 3, 4, 5];

export function useBottomSheetBackHandler(sheetRef: RefObject<BottomSheetModal | null>): void {
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      const sheet = sheetRef.current;
      // Gorhom keeps the modal status on the instance but does not expose it
      // in the public BottomSheetModal type.
      const status = (sheet as unknown as { status?: { current?: number } } | null)?.status
        ?.current;
      if (sheet && status !== undefined && PRESENTED_STATUSES.includes(status)) {
        sheet.dismiss();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [sheetRef]);
}
