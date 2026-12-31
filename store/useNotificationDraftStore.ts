import { create } from "zustand";
import type { PendingDraft } from "@/modules/verdant-notification-listener";

interface NotificationDraftState {
  pendingDraft: PendingDraft | null;
  pendingDraftId: string | null;
  isRouting: boolean;
  setPendingDraft: (draft: PendingDraft | null) => void;
  setIsRouting: (value: boolean) => void;
  clearPendingDraft: () => void;
}

export const useNotificationDraftStore = create<NotificationDraftState>((set) => ({
  pendingDraft: null,
  pendingDraftId: null,
  isRouting: false,
  setPendingDraft: (draft) =>
    set({
      pendingDraft: draft,
      pendingDraftId: draft?.id ?? null,
    }),
  setIsRouting: (value) => set({ isRouting: value }),
  clearPendingDraft: () => set({ pendingDraft: null, pendingDraftId: null, isRouting: false }),
}));
