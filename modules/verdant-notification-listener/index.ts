import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

export type DraftType = "expense" | "income";

export type PendingDraft = {
  id: string;
  pkg: string;
  postTime: number;
  type: DraftType;
  amount: number;
  merchant: string;
  transactionDate: number;
  templateId: string;
  notificationKeyHash: string;
  groupKeyHash: string | null;
  dedupeHash: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
};

export type ListenerStatus = {
  listenerEnabled: boolean;
  postNotificationsGranted: boolean;
  packageName: string;
};

type VerdantNotificationListenerNativeModule = {
  getListenerStatus(): ListenerStatus;
  getAllowlist(): string[];
  setAllowlist(packages: string[]): string[];
  openListenerSettings(): void;
  requestPostNotificationsAsync(): Promise<boolean | { granted?: boolean; status?: string }>;
  getPendingDraftId(): string | null;
  clearPendingDraftIntent(): boolean;
  getDraft(draftId: string): PendingDraft | null;
  listDrafts(): PendingDraft[];
  consumeDraft(draftId: string): PendingDraft | null;
  ignoreDraft(draftId: string): boolean;
  dismissDraft(draftId: string): boolean;
  clearAllDrafts(): number;
};

const NativeModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<VerdantNotificationListenerNativeModule>(
        "VerdantNotificationListener",
      )
    : null;

function unavailable<T>(fallback: T): T {
  return fallback;
}

export function isSupported(): boolean {
  return NativeModule != null;
}

export function getListenerStatus(): ListenerStatus {
  if (!NativeModule) {
    return {
      listenerEnabled: false,
      postNotificationsGranted: false,
      packageName: "",
    };
  }
  return NativeModule.getListenerStatus();
}

export function getAllowlist(): string[] {
  if (!NativeModule) return unavailable([]);
  return NativeModule.getAllowlist();
}

export function setAllowlist(packages: string[]): string[] {
  if (!NativeModule) return unavailable([]);
  return NativeModule.setAllowlist(packages);
}

export function openListenerSettings(): void {
  if (!NativeModule) return;
  NativeModule.openListenerSettings();
}

export async function requestPostNotificationsAsync(): Promise<boolean> {
  if (!NativeModule) return false;
  const result = await NativeModule.requestPostNotificationsAsync();
  if (typeof result === "boolean") return result;
  if (result && typeof result === "object") {
    if (typeof result.granted === "boolean") return result.granted;
    if (typeof result.status === "string") return result.status === "granted";
  }
  return false;
}

export function getPendingDraftId(): string | null {
  if (!NativeModule) return null;
  return NativeModule.getPendingDraftId();
}

export function clearPendingDraftIntent(): boolean {
  if (!NativeModule) return false;
  return NativeModule.clearPendingDraftIntent();
}

export function getDraft(draftId: string): PendingDraft | null {
  if (!NativeModule) return null;
  return NativeModule.getDraft(draftId);
}

export function listDrafts(): PendingDraft[] {
  if (!NativeModule) return [];
  return NativeModule.listDrafts();
}

export function consumeDraft(draftId: string): PendingDraft | null {
  if (!NativeModule) return null;
  return NativeModule.consumeDraft(draftId);
}

export function ignoreDraft(draftId: string): boolean {
  if (!NativeModule) return false;
  return NativeModule.ignoreDraft(draftId);
}

export function dismissDraft(draftId: string): boolean {
  if (!NativeModule) return false;
  return NativeModule.dismissDraft(draftId);
}

export function clearAllDrafts(): number {
  if (!NativeModule) return 0;
  return NativeModule.clearAllDrafts();
}

export const VERDANT_NOTIFICATION_LISTENER = {
  isSupported,
  getListenerStatus,
  getAllowlist,
  setAllowlist,
  openListenerSettings,
  requestPostNotificationsAsync,
  getPendingDraftId,
  clearPendingDraftIntent,
  getDraft,
  listDrafts,
  consumeDraft,
  ignoreDraft,
  dismissDraft,
  clearAllDrafts,
} as const;
