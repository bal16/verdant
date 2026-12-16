import * as React from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { toast } from 'sonner';
import { z } from 'zod';

import PageContainer from '@/components/layout/page-container';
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
import { SubmitButton } from '@/components/forms/submit-button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  createInviteFn,
  revokeInviteFn,
  type AdminInviteRow
} from '@/features/admin/api/invites.functions';
import { adminInvitesKeys, listInvitesQueryOptions } from '@/features/admin/api/queries';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import { useAppForm } from '@/lib/form';
import { fillTemplate, formatDateInTimeZone } from '@/lib/format';
import type { WebLocale } from '@/lib/i18n';
import { useLocaleCopy } from '@/lib/locale-context';

export const Route = createFileRoute('/dashboard/admin/invites')({
  // Admin-only page. The parent /dashboard guard runs first and
  // redirects anonymous visitors to sign-in, so by the time this
  // beforeLoad runs `context.user` is a signed-in user: a non-admin
  // bounces to the overview rather than ever rendering the admin
  // surface (the server functions re-check requireAdminUser anyway).
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) {
      throw redirect({ to: '/dashboard/overview' });
    }
    return { user: context.user };
  },
  head: () => ({
    meta: [{ title: 'SpendSense: Admin invites' }]
  }),
  component: InvitesPage
});

// The null-timeZone fallback is defensive only: InvitesPage gates
// the list query and the page skeleton on the resolved browser tz
// (transactions.tsx pattern), so rows never render before a zone
// exists — unlike a raw-ISO flash during hydration.
function formatInviteDate(isoInstant: string, timeZone: string | null, locale: WebLocale): string {
  if (!timeZone) return isoInstant;
  return formatDateInTimeZone(isoInstant, timeZone, locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function InvitesPage() {
  const { copy } = useLocaleCopy();
  useDocumentTitle(copy.admin.invites.documentTitle);
  const timeZone = useBrowserTimeZone();
  // Transactions.tsx pattern: the query stays disabled until the
  // browser tz resolves (null during SSR/hydration) and the page
  // skeleton covers both states, so invite rows can never render
  // with unformatted ISO dates. listInvitesFn takes no tz argument
  // (dates are formatted client-side), so unlike the transactions
  // queries there is no '' placeholder to keep unsent — the disabled
  // query simply does not fire.
  const invitesQuery = useQuery({
    ...listInvitesQueryOptions(),
    enabled: Boolean(timeZone)
  });
  const isPending = invitesQuery.isPending || !timeZone;

  return (
    <PageContainer
      pageTitle={copy.admin.invites.title}
      pageDescription={copy.admin.invites.subtitle}
      isLoading={isPending}
    >
      <div className='flex flex-col gap-10'>
        <CreateInviteSection />
        <InviteListSection invitesQuery={invitesQuery} timeZone={timeZone} />
      </div>
    </PageContainer>
  );
}

function CreateInviteSection() {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();

  // Built in-component so validation messages come from the localized
  // dictionary rather than hardcoded English (same pattern as the
  // profile form). Zod v4 pipe: trim first, then the top-level
  // z.email() check (ctx7 /colinhacks/zod "z.email() top-level email
  // schema v4"); the server validator re-normalizes on submit.
  const inviteFormSchema = z.object({
    email: z
      .string()
      .trim()
      .min(1, copy.admin.invites.emailRequired)
      .pipe(z.email(copy.admin.invites.emailInvalid))
  });

  const form = useAppForm({
    defaultValues: { email: '' },
    validators: { onSubmit: inviteFormSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        const result = await createInviteFn({
          data: { email: value.email.trim().toLowerCase() }
        });
        formApi.reset();
        await queryClient.invalidateQueries({ queryKey: adminInvitesKeys.list });
        // created:false is the friendly already-invited outcome from
        // the idempotent server core — info, not an error.
        if (result.created) {
          toast.success(copy.admin.invites.createdToast);
        } else {
          toast.info(copy.admin.invites.alreadyInvitedToast);
        }
      } catch {
        toast.error(copy.admin.invites.createFailedToast);
      }
    }
  });

  return (
    <section className='flex flex-col gap-4 rounded-xl border p-4 sm:p-6'>
      <h2 className='text-base font-medium'>{copy.admin.invites.createTitle}</h2>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <div className='flex flex-col gap-4 sm:flex-row sm:items-start'>
          <div className='w-full max-w-md min-w-0'>
            <form.AppField
              name='email'
              children={(field) => (
                <field.TextField
                  label={copy.admin.invites.emailLabel}
                  required
                  type='email'
                  autoComplete='off'
                  placeholder={copy.admin.invites.emailPlaceholder}
                  description={copy.admin.invites.emailDescription}
                />
              )}
            />
          </div>
          <form.AppForm>
            {/* WHY mt-7 on sm+: offsets the field's label row+gaps so the
                button aligns with the input itself, not the label. */}
            <SubmitButton className='sm:mt-7'>{copy.admin.invites.createButton}</SubmitButton>
          </form.AppForm>
        </div>
      </form>
    </section>
  );
}

function InviteListSection({
  invitesQuery,
  timeZone
}: {
  invitesQuery: UseQueryResult<AdminInviteRow[]>;
  timeZone: string | null;
}) {
  const { copy, locale } = useLocaleCopy();

  return (
    <section className='flex flex-col gap-4'>
      <h2 className='text-base font-medium'>{copy.admin.invites.listTitle}</h2>
      {invitesQuery.isPending ? (
        <p className='text-sm text-muted-foreground'>{copy.admin.invites.loading}</p>
      ) : invitesQuery.isError ? (
        <div className='flex flex-col items-start gap-3'>
          <p role='alert' className='text-sm text-destructive'>
            {copy.common.loadFailed}
          </p>
          <Button type='button' variant='outline' onClick={() => void invitesQuery.refetch()}>
            {copy.common.retry}
          </Button>
        </div>
      ) : (
        <div className='rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{copy.admin.invites.emailColumn}</TableHead>
                <TableHead>{copy.admin.invites.statusColumn}</TableHead>
                <TableHead>{copy.admin.invites.invitedAtColumn}</TableHead>
                <TableHead>{copy.admin.invites.redeemedAtColumn}</TableHead>
                <TableHead className='text-right'>{copy.admin.invites.actionsColumn}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitesQuery.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className='h-24 text-center'>
                    {copy.admin.invites.noInvites}
                  </TableCell>
                </TableRow>
              ) : (
                invitesQuery.data.map((invite) => (
                  <InviteRow key={invite.id} invite={invite} timeZone={timeZone} locale={locale} />
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function InviteRow({
  invite,
  timeZone,
  locale
}: {
  invite: AdminInviteRow;
  timeZone: string | null;
  locale: WebLocale;
}) {
  const { copy } = useLocaleCopy();

  return (
    <TableRow>
      <TableCell className='font-medium'>{invite.email}</TableCell>
      <TableCell>
        <Badge variant={invite.redeemed ? 'default' : 'outline'}>
          {invite.redeemed ? copy.admin.invites.statusRedeemed : copy.admin.invites.statusPending}
        </Badge>
      </TableCell>
      <TableCell className='tabular-nums'>
        {formatInviteDate(invite.createdAtISO, timeZone, locale)}
      </TableCell>
      <TableCell className='tabular-nums'>
        {invite.redeemedAtISO ? (
          formatInviteDate(invite.redeemedAtISO, timeZone, locale)
        ) : (
          <span className='text-muted-foreground'>{copy.admin.invites.notRedeemed}</span>
        )}
      </TableCell>
      <TableCell className='text-right'>
        {/* Redeemed invites are audit history: no revoke action at
            all (the server also refuses to delete them). */}
        {!invite.redeemed && <RevokeInviteAction invite={invite} />}
      </TableCell>
    </TableRow>
  );
}

function RevokeInviteAction({ invite }: { invite: AdminInviteRow }) {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [isRevoking, setIsRevoking] = React.useState(false);

  const handleRevoke = async () => {
    setIsRevoking(true);
    try {
      const result = await revokeInviteFn({ data: { id: invite.id } });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: adminInvitesKeys.list });
      if (result.revoked) {
        toast.success(copy.admin.invites.revokedToast);
      } else if (result.reason === 'redeemed') {
        toast.info(copy.admin.invites.alreadyRedeemedToast);
      } else {
        toast.info(copy.admin.invites.inviteNotFoundToast);
      }
    } catch {
      toast.error(copy.admin.invites.revokeFailedToast);
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button type='button' variant='outline' size='sm' />}>
        {copy.admin.invites.revokeButton}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.admin.invites.revokeDialogTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {fillTemplate(copy.admin.invites.revokeDialogDescription, { email: invite.email })}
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
            {copy.admin.invites.revokeConfirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
