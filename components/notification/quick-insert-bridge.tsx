import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { createLogger } from "@/lib/logger";
import {
  clearPendingDraftIntent,
  getDraft,
  getPendingDraftId,
  isSupported,
} from "@/modules/verdant-notification-listener";
import { useNotificationDraftStore } from "@/store/useNotificationDraftStore";
import { useSettingsStore } from "@/store/useSettingsStore";

const logger = createLogger("QuickInsertBridge");

function isAddTransactionPath(pathname: string): boolean {
  return pathname === "/add-transaction" || pathname.endsWith("/add-transaction");
}

export function QuickInsertBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const isLocked = useSettingsStore((s) => s.isAppLocked);
  const isLockResolved = useSettingsStore((s) => s._isAppLockResolved);
  const pendingDraftId = useNotificationDraftStore((s) => s.pendingDraftId);
  const isRouting = useNotificationDraftStore((s) => s.isRouting);
  const setPendingDraft = useNotificationDraftStore((s) => s.setPendingDraft);
  const setIsRouting = useNotificationDraftStore((s) => s.setIsRouting);
  const handledIdRef = useRef<string | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const consumeIntent = useCallback(() => {
    if (!isSupported()) return;
    if (!isLockResolved || isLocked) return;
    if (isRouting) return;

    let draftId: string | null = null;
    try {
      draftId = getPendingDraftId();
    } catch (err) {
      logger.warn("Failed to read pending draft intent", { err, cause: err });
      return;
    }

    if (!draftId) return;
    if (handledIdRef.current === draftId || pendingDraftId === draftId) {
      try {
        clearPendingDraftIntent();
      } catch {
        // ignore
      }
      return;
    }

    let draft = null;
    try {
      draft = getDraft(draftId);
    } catch (err) {
      logger.warn("Failed to read pending draft payload", { err, cause: err, draftId });
    }

    try {
      clearPendingDraftIntent();
    } catch (err) {
      logger.warn("Failed to clear pending draft intent", { err, cause: err, draftId });
    }

    if (!draft) {
      handledIdRef.current = draftId;
      return;
    }

    const currentPath = pathnameRef.current;
    if (isAddTransactionPath(currentPath)) {
      // If already on add-transaction, store draft but don't push a duplicate route.
      setPendingDraft(draft);
      handledIdRef.current = draftId;
      return;
    }

    handledIdRef.current = draftId;
    setPendingDraft(draft);
    setIsRouting(true);
    try {
      router.push({ pathname: "/add-transaction", params: { draftId: draft.id } });
    } catch (err) {
      logger.warn("Failed to navigate to draft prefill", { err, cause: err, draftId: draft.id });
      setIsRouting(false);
    }
  }, [isLockResolved, isLocked, isRouting, pendingDraftId, router, setIsRouting, setPendingDraft]);

  useEffect(() => {
    consumeIntent();
  }, [consumeIntent]);

  useEffect(() => {
    if (!isSupported()) return;
    const onChange = (state: AppStateStatus) => {
      if (state === "active") {
        consumeIntent();
      }
    };
    const sub = AppState.addEventListener("change", onChange);
    return () => sub.remove();
  }, [consumeIntent]);

  useEffect(() => {
    // When we land on add-transaction for a pending draft, release routing lock.
    if (isRouting && isAddTransactionPath(pathname)) {
      setIsRouting(false);
    }
  }, [isRouting, pathname, setIsRouting]);

  return null;
}
