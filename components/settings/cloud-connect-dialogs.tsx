import { useTranslation } from "react-i18next";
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
import { Text } from "@/components/ui/text";
import type { LocalDataCounts } from "@/services/sync-cloud.service";

export type ConnectDialogKind = "adoption" | "identity-switch" | "wipe-confirm" | null;

export interface CloudConnectDialogsProps {
  dialog: ConnectDialogKind;
  /**
   * True while the app lock is unresolved or locked. These dialogs are
   * native Modals, which always render above the lock screen (a plain
   * overlay), so a connect flow that finishes while locked (e.g. the
   * OAuth return) would expose its destructive actions before unlock.
   * Suppressing `open` hides them without touching the dialog state or
   * pending decision, so the flow re-presents itself after unlock.
   */
  locked: boolean;
  counts: LocalDataCounts;
  busy: boolean;
  onCancelAdoption: () => void;
  onConfirmAdoption: () => void;
  onCancelIdentitySwitch: () => void;
  onExportBackup: () => void;
  onRequestWipe: () => void;
  onDismissWipeConfirm: () => void;
  onConfirmWipe: () => void;
}

/**
 * Presentational dialogs for the cloud connect flow (Task 10):
 * first-login adoption, identity switch and its destructive
 * confirmation. All decisions and side effects live in
 * `cloud-account-section.tsx`; dismissing a dialog is routed to the same
 * handler as its explicit cancel button so an Android back press can
 * never leave the flow half-applied.
 */
export const CloudConnectDialogs = ({
  dialog,
  locked,
  counts,
  busy,
  onCancelAdoption,
  onConfirmAdoption,
  onCancelIdentitySwitch,
  onExportBackup,
  onRequestWipe,
  onDismissWipeConfirm,
  onConfirmWipe,
}: CloudConnectDialogsProps) => {
  const { t } = useTranslation();

  return (
    <>
      <AlertDialog
        open={!locked && dialog === "adoption"}
        onOpenChange={(open) => {
          if (!open) onCancelAdoption();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cloud_adoption_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("cloud_adoption_body", {
                wallets: counts.wallets,
                transactions: counts.transactions,
                budgets: counts.budgets,
                categories: counts.categories,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy} onPress={onCancelAdoption}>
              {t("cloud_adoption_cancel")}
            </AlertDialogCancel>
            <AlertDialogAction disabled={busy} onPress={onConfirmAdoption}>
              {t("cloud_adoption_confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!locked && dialog === "identity-switch"}
        onOpenChange={(open) => {
          if (!open) onCancelIdentitySwitch();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cloud_identity_switch_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("cloud_identity_switch_body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col">
            <AlertDialogAction className="w-full" disabled={busy} onPress={onExportBackup}>
              {t("cloud_export_backup_first")}
            </AlertDialogAction>
            <AlertDialogAction
              className="w-full bg-destructive"
              disabled={busy}
              onPress={onRequestWipe}
            >
              <Text className="font-medium text-destructive-foreground">
                {t("cloud_wipe_local_data")}
              </Text>
            </AlertDialogAction>
            <AlertDialogCancel className="w-full" disabled={busy} onPress={onCancelIdentitySwitch}>
              {t("cloud_sign_out_cancel")}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!locked && dialog === "wipe-confirm"}
        onOpenChange={(open) => {
          if (!open) onDismissWipeConfirm();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("cloud_wipe_confirm_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("cloud_wipe_confirm_message")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy} onPress={onDismissWipeConfirm}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction className="bg-destructive" disabled={busy} onPress={onConfirmWipe}>
              <Text className="font-medium text-destructive-foreground">
                {t("cloud_wipe_confirm_action")}
              </Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
