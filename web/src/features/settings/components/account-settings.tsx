import { useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigate, type NavigateOptions } from '@tanstack/react-router';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authKeys } from '@/features/auth/api/queries';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import { fillTemplate, formatDateInTimeZone } from '@/lib/format';
import { useLocaleCopy } from '@/lib/locale-context';
import { authClient } from '@/lib/auth-client';
import type { WebLocale } from '@/lib/i18n';
import {
  UNKNOWN_DEVICE_LABEL,
  deleteMyAccountFn,
  exportMyDataFn,
  revokeMySessionFn,
  type AccountExportFormat,
  type MySessionRow
} from '../api/account.functions';
import { mySessionsQueryOptions, settingsKeys } from '../api/queries';
import { SettingsSection } from './settings-section';

// WHY sign-out is best-effort here: revoking the current session (or
// deleting the account) already destroyed the server session row, so
// the client sign-out call may legitimately fail — the cookie/query
// eviction and navigation below are what actually end the local
// dashboard session, mirroring the header's sign-out eviction.
async function signOutBestEffortAndEvict(
  queryClient: QueryClient,
  navigate: (options: NavigateOptions) => Promise<unknown>
): Promise<void> {
  try {
    await authClient.signOut();
  } catch {
    // Session already gone server-side; nothing left to sign out.
  }
  queryClient.removeQueries({ queryKey: authKeys.user });
  await navigate({ to: '/auth/sign-in' });
}

function formatSessionDate(isoInstant: string, timeZone: string | null, locale: WebLocale): string {
  if (!timeZone) return isoInstant;
  return formatDateInTimeZone(isoInstant, timeZone, locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function AccountSettings() {
  const { copy } = useLocaleCopy();
  useDocumentTitle(copy.settings.accountDocumentTitle);

  return (
    <div className='flex flex-col gap-10'>
      <SecuritySection />
      <DataSection />
      <DangerZone />
    </div>
  );
}

function SecuritySection() {
  const { copy, locale } = useLocaleCopy();
  const timeZone = useBrowserTimeZone();
  const sessionsQuery = useQuery(mySessionsQueryOptions());

  return (
    <SettingsSection
      title={copy.settings.account.securityTitle}
      description={copy.settings.account.securityDescription}
    >
      {sessionsQuery.isPending ? (
        <p className='text-sm text-muted-foreground'>{copy.settings.account.loadingSessions}</p>
      ) : sessionsQuery.isError ? (
        <div className='flex flex-col items-start gap-3'>
          <p role='alert' className='text-sm text-destructive'>
            {copy.common.loadFailed}
          </p>
          <Button type='button' variant='outline' onClick={() => void sessionsQuery.refetch()}>
            {copy.common.retry}
          </Button>
        </div>
      ) : sessionsQuery.data.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{copy.settings.account.noSessions}</p>
      ) : (
        <ul className='flex flex-col gap-3'>
          {sessionsQuery.data.map((session) => (
            <SessionRow key={session.id} session={session} timeZone={timeZone} locale={locale} />
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

function SessionRow({
  session,
  timeZone,
  locale
}: {
  session: MySessionRow;
  timeZone: string | null;
  locale: WebLocale;
}) {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  // The core returns the English sentinel for unrecognized agents
  // (proper-noun heuristics stay locale-independent); swap it for the
  // localized fallback phrase here at the presentation layer.
  const deviceLabel =
    session.deviceLabel === UNKNOWN_DEVICE_LABEL
      ? copy.settings.account.unknownDevice
      : session.deviceLabel;

  const handleRevoke = async () => {
    setIsRevoking(true);
    try {
      const result = await revokeMySessionFn({ data: { sessionId: session.id } });
      if (!result.revoked) {
        toast.info(copy.settings.account.sessionNotRevokedToast);
        setOpen(false);
        return;
      }
      setOpen(false);
      if (session.current) {
        await signOutBestEffortAndEvict(queryClient, navigate);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: settingsKeys.sessions });
      toast.success(copy.settings.account.revokedToast);
    } catch {
      toast.error(copy.settings.account.revokeFailedToast);
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <li className='flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4'>
      <div className='flex min-w-0 flex-col gap-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <span className='font-medium'>{deviceLabel}</span>
          {session.current && <Badge>{copy.settings.account.currentBadge}</Badge>}
        </div>
        <p className='text-sm text-muted-foreground'>
          {copy.settings.account.createdAt}:{' '}
          {formatSessionDate(session.createdAtISO, timeZone, locale)}
        </p>
        <p className='text-sm text-muted-foreground'>
          {copy.settings.account.expiresAt}:{' '}
          {formatSessionDate(session.expiresAtISO, timeZone, locale)}
        </p>
      </div>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger render={<Button type='button' variant='outline' size='sm' />}>
          {copy.settings.account.revokeButton}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.settings.account.revokeDialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {session.current
                ? copy.settings.account.revokeDialogDescriptionCurrent
                : copy.settings.account.revokeDialogDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.common.cancel}</AlertDialogCancel>
            <Button
              type='button'
              variant='destructive'
              disabled={isRevoking}
              onClick={() => void handleRevoke()}
            >
              {copy.settings.account.revokeConfirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function downloadExport(content: string, mimeType: string, fileName: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Deferred revoke: revoking synchronously in the same tick can
  // abort the download navigation in some browsers before it starts.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function DataSection() {
  const { copy } = useLocaleCopy();
  const [busyFormat, setBusyFormat] = useState<AccountExportFormat | null>(null);

  const handleExport = async (format: AccountExportFormat) => {
    setBusyFormat(format);
    try {
      const result = await exportMyDataFn({ data: { format } });
      downloadExport(result.content, result.mimeType, result.fileName);
      toast.success(copy.settings.account.exportedToast);
    } catch {
      toast.error(copy.settings.account.exportFailedToast);
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <SettingsSection
      title={copy.settings.account.dataTitle}
      description={copy.settings.account.dataDescription}
    >
      <div className='flex flex-col gap-4'>
        <ExportRow
          label={copy.settings.account.exportJsonButton}
          description={copy.settings.account.exportJsonDescription}
          disabled={busyFormat !== null}
          onClick={() => void handleExport('json')}
        />
        <ExportRow
          label={copy.settings.account.exportCsvButton}
          description={copy.settings.account.exportCsvDescription}
          disabled={busyFormat !== null}
          onClick={() => void handleExport('csv')}
        />
      </div>
    </SettingsSection>
  );
}

function ExportRow({
  label,
  description,
  disabled,
  onClick
}: {
  label: string;
  description: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4'>
      <p className='text-sm text-muted-foreground'>{description}</p>
      <Button type='button' variant='outline' disabled={disabled} onClick={onClick}>
        {label}
      </Button>
    </div>
  );
}

function DangerZone() {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteMyAccountFn();
      setOpen(false);
      setConfirmText('');
      await signOutBestEffortAndEvict(queryClient, navigate);
    } catch {
      toast.error(copy.settings.account.deleteFailedToast);
      setIsDeleting(false);
    }
  };

  return (
    <section className='flex flex-col gap-4 rounded-xl border border-destructive/30 p-4 sm:p-6'>
      <div className='flex flex-col gap-1'>
        <h3 className='font-medium text-destructive'>{copy.settings.account.dangerTitle}</h3>
        <p className='text-sm text-muted-foreground'>{copy.settings.account.dangerDescription}</p>
      </div>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setConfirmText('');
        }}
      >
        <AlertDialogTrigger render={<Button type='button' variant='destructive' />}>
          {copy.settings.account.deleteButton}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.settings.account.deleteDialogTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {copy.settings.account.deleteDialogDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className='flex flex-col gap-2'>
            <Label htmlFor='delete-confirm' className='font-normal'>
              {fillTemplate(copy.settings.account.deleteConfirmLabel, { word: 'DELETE' })}
            </Label>
            <Input
              id='delete-confirm'
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete='off'
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.common.cancel}</AlertDialogCancel>
            <Button
              type='button'
              variant='destructive'
              disabled={confirmText !== 'DELETE' || isDeleting}
              onClick={() => void handleDelete()}
            >
              {copy.settings.account.deleteConfirmButton}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
