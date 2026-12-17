import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import {
  MAX_TOKEN_NAME_LENGTH,
  createMyTokenFn,
  revokeMyTokenFn,
  type CreatedToken,
  type McpTokenScope,
  type TokenSummary
} from '@/features/settings/api/tokens.functions';
import { myTokensQueryOptions, settingsKeys } from '@/features/settings/api/queries';
import { SettingsSection } from '@/features/settings/components/settings-section';
import { formatDateInTimeZone } from '@/lib/format';
import type { WebLocale } from '@/lib/i18n';
import { useLocaleCopy } from '@/lib/locale-context';

// The head title is the static SSR fallback; TokensSettings replaces it
// with the localized document title after mount (Task 12 pattern, since
// route head options cannot read the locale cookie).
export const Route = createFileRoute('/dashboard/settings/tokens')({
  head: () => ({ meta: [{ title: 'SpendSense: API tokens' }] }),
  component: TokensSettings
});

// The null-timeZone fallback is defensive only (raw ISO during
// hydration), same as the account page.
function formatTokenDate(isoInstant: string, timeZone: string | null, locale: WebLocale): string {
  if (!timeZone) return isoInstant;
  return formatDateInTimeZone(isoInstant, timeZone, locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function TokensSettings() {
  const { copy } = useLocaleCopy();
  useDocumentTitle(copy.settings.tokensDocumentTitle);
  const timeZone = useBrowserTimeZone();
  const tokensQuery = useQuery(myTokensQueryOptions());

  return (
    <SettingsSection
      title={copy.settings.tokens.title}
      description={copy.settings.tokens.description}
    >
      <div className='flex flex-col gap-4'>
        <div className='flex justify-end'>
          <CreateTokenDialog />
        </div>

        {tokensQuery.isPending ? (
          <p className='text-sm text-muted-foreground'>{copy.settings.tokens.loading}</p>
        ) : tokensQuery.isError ? (
          <div className='flex flex-col items-start gap-3'>
            <p role='alert' className='text-sm text-destructive'>
              {copy.common.loadFailed}
            </p>
            <Button type='button' variant='outline' onClick={() => void tokensQuery.refetch()}>
              {copy.common.retry}
            </Button>
          </div>
        ) : tokensQuery.data.length === 0 ? (
          <p className='text-sm text-muted-foreground'>{copy.settings.tokens.empty}</p>
        ) : (
          <TokenTable tokens={tokensQuery.data} timeZone={timeZone} />
        )}
      </div>
    </SettingsSection>
  );
}

function TokenTable({ tokens, timeZone }: { tokens: TokenSummary[]; timeZone: string | null }) {
  const { copy, locale } = useLocaleCopy();

  return (
    <div className='rounded-lg border'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{copy.settings.tokens.nameColumn}</TableHead>
            <TableHead>{copy.settings.tokens.scopeColumn}</TableHead>
            <TableHead>{copy.settings.tokens.createdAtColumn}</TableHead>
            <TableHead>{copy.settings.tokens.expiresAtColumn}</TableHead>
            <TableHead>{copy.settings.tokens.lastUsedColumn}</TableHead>
            <TableHead>{copy.settings.tokens.statusColumn}</TableHead>
            <TableHead className='text-right'>{copy.settings.tokens.actionsColumn}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tokens.map((token) => (
            <TokenRow key={token.id} token={token} timeZone={timeZone} locale={locale} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// Display-only status derived at render time from the stored timestamps.
// Kept as a module helper (like the date formatters) so the components stay
// free of direct clock reads; the server remains the authority that rejects
// expired/revoked tokens.
type TokenStatus = 'active' | 'expired' | 'revoked';

const tokenStatus = (token: TokenSummary): TokenStatus => {
  if (token.revokedAt !== null) return 'revoked';
  if (token.expiresAt !== null && new Date(token.expiresAt).getTime() <= Date.now()) {
    return 'expired';
  }
  return 'active';
};

function TokenRow({
  token,
  timeZone,
  locale
}: {
  token: TokenSummary;
  timeZone: string | null;
  locale: WebLocale;
}) {
  const { copy } = useLocaleCopy();
  const status = tokenStatus(token);
  const revoked = status === 'revoked';

  return (
    <TableRow>
      <TableCell>
        <div className='flex flex-col'>
          <span className='font-medium'>{token.name}</span>
          <span className='text-xs text-muted-foreground'>•••• {token.tokenLast4}</span>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant='outline'>
          {token.scope === 'read_write'
            ? copy.settings.tokens.scopeReadWrite
            : copy.settings.tokens.scopeRead}
        </Badge>
      </TableCell>
      <TableCell className='tabular-nums'>
        {formatTokenDate(token.createdAt, timeZone, locale)}
      </TableCell>
      <TableCell className='tabular-nums'>
        {token.expiresAt ? (
          formatTokenDate(token.expiresAt, timeZone, locale)
        ) : (
          <span className='text-muted-foreground'>{copy.settings.tokens.neverExpires}</span>
        )}
      </TableCell>
      <TableCell className='tabular-nums'>
        {token.lastUsedAt ? (
          formatTokenDate(token.lastUsedAt, timeZone, locale)
        ) : (
          <span className='text-muted-foreground'>{copy.settings.tokens.neverUsed}</span>
        )}
      </TableCell>
      <TableCell>
        {status === 'revoked' ? (
          <Badge variant='destructive'>{copy.settings.tokens.statusRevoked}</Badge>
        ) : status === 'expired' ? (
          <Badge variant='outline'>{copy.settings.tokens.statusExpired}</Badge>
        ) : (
          <Badge>{copy.settings.tokens.statusActive}</Badge>
        )}
      </TableCell>
      <TableCell className='text-right'>
        {/* Revoked tokens are history: the server reports revoked:false
            for a second revoke, so the action would only be a no-op. */}
        {!revoked && <RevokeTokenAction token={token} />}
      </TableCell>
    </TableRow>
  );
}

function RevokeTokenAction({ token }: { token: TokenSummary }) {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  const handleRevoke = async () => {
    setIsRevoking(true);
    try {
      const result = await revokeMyTokenFn({ data: { id: token.id } });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: settingsKeys.tokens });
      if (result.revoked) {
        toast.success(copy.settings.tokens.revokedToast);
      } else {
        toast.info(copy.settings.tokens.tokenNotRevokedToast);
      }
    } catch {
      toast.error(copy.settings.tokens.revokeFailedToast);
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button type='button' variant='outline' size='sm' />}>
        {copy.settings.tokens.revokeButton}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.settings.tokens.revokeDialogTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {copy.settings.tokens.revokeDialogDescription}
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
            {copy.settings.tokens.revokeConfirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type TokenExpiryOption = '365' | '30' | 'never';

function CreateTokenDialog() {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<McpTokenScope>('read');
  const [expiry, setExpiry] = useState<TokenExpiryOption>('365');
  const [nameError, setNameError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // Holds the plaintext exactly as long as the reveal dialog is open:
  // closing it drops the value, and no list query ever carries it.
  const [createdToken, setCreatedToken] = useState<CreatedToken | null>(null);

  const scopeOptions = [
    { value: 'read', label: copy.settings.tokens.scopeRead },
    { value: 'read_write', label: copy.settings.tokens.scopeReadWrite }
  ];
  const expiryOptions = [
    { value: '365', label: copy.settings.tokens.expiryOneYear },
    { value: '30', label: copy.settings.tokens.expiryThirtyDays },
    { value: 'never', label: copy.settings.tokens.expiryNever }
  ];

  const resetForm = () => {
    setName('');
    setScope('read');
    setExpiry('365');
    setNameError(null);
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(copy.settings.tokens.nameRequired);
      return;
    }
    if (trimmed.length > MAX_TOKEN_NAME_LENGTH) {
      setNameError(copy.settings.tokens.nameTooLong);
      return;
    }

    setIsCreating(true);
    try {
      const created = await createMyTokenFn({
        data: {
          name: trimmed,
          scope,
          expiresInDays: expiry === 'never' ? null : Number(expiry)
        }
      });
      setOpen(false);
      resetForm();
      setCreatedToken(created);
      await queryClient.invalidateQueries({ queryKey: settingsKeys.tokens });
      toast.success(copy.settings.tokens.createdToast);
    } catch {
      toast.error(copy.settings.tokens.createFailedToast);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setNameError(null);
        }}
      >
        <DialogTrigger render={<Button type='button' />}>
          {copy.settings.tokens.createButton}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy.settings.tokens.createDialogTitle}</DialogTitle>
            <DialogDescription>{copy.settings.tokens.createDialogDescription}</DialogDescription>
          </DialogHeader>

          <div className='flex flex-col gap-4'>
            <div className='flex flex-col gap-2'>
              <Label htmlFor='token-name'>{copy.settings.tokens.nameLabel}</Label>
              <Input
                id='token-name'
                value={name}
                maxLength={MAX_TOKEN_NAME_LENGTH}
                autoComplete='off'
                placeholder={copy.settings.tokens.namePlaceholder}
                aria-invalid={nameError !== null}
                onChange={(event) => {
                  setName(event.target.value);
                  if (nameError) setNameError(null);
                }}
              />
              {nameError && <p className='text-xs text-destructive'>{nameError}</p>}
            </div>

            <div className='flex flex-col gap-2'>
              <Label>{copy.settings.tokens.scopeLabel}</Label>
              <Select
                items={scopeOptions}
                value={scope}
                onValueChange={(value) => {
                  if (value === 'read' || value === 'read_write') setScope(value);
                }}
              >
                <SelectTrigger aria-label={copy.settings.tokens.scopeLabel} className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {scopeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <p className='text-xs text-muted-foreground'>
                {copy.settings.tokens.scopeDescription}
              </p>
            </div>

            <div className='flex flex-col gap-2'>
              <Label>{copy.settings.tokens.expiryLabel}</Label>
              <Select
                items={expiryOptions}
                value={expiry}
                onValueChange={(value) => {
                  if (value === '365' || value === '30' || value === 'never') setExpiry(value);
                }}
              >
                <SelectTrigger aria-label={copy.settings.tokens.expiryLabel} className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {expiryOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => setOpen(false)}>
              {copy.common.cancel}
            </Button>
            <Button type='button' disabled={isCreating} onClick={() => void handleCreate()}>
              {copy.settings.tokens.createSubmit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RevealTokenDialog token={createdToken} onClose={() => setCreatedToken(null)} />
    </>
  );
}

function RevealTokenDialog({
  token,
  onClose
}: {
  token: CreatedToken | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={token !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent showCloseButton={false}>
        {/* Keyed body: a new token remounts it, resetting the copied state. */}
        {token && <RevealTokenBody key={token.id} token={token} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RevealTokenBody({ token, onDone }: { token: CreatedToken; onDone: () => void }) {
  const { copy } = useLocaleCopy();
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // The reveal dialog only renders after a create round-trip (always
  // client-side), so reading navigator during render is hydration-safe.
  const canCopy = typeof navigator !== 'undefined' && Boolean(navigator.clipboard);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(token.plaintext);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      // Insecure context or denied permission: the read-only input stays
      // selectable so the user can copy manually.
      setCopyFailed(true);
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{copy.settings.tokens.revealDialogTitle}</DialogTitle>
        <DialogDescription>{copy.settings.tokens.revealDialogDescription}</DialogDescription>
      </DialogHeader>

      <div className='flex flex-col gap-3'>
        <div className='flex gap-2'>
          <Input
            ref={inputRef}
            readOnly
            value={token.plaintext}
            aria-label={copy.settings.tokens.revealDialogTitle}
            className='font-mono text-xs'
            onFocus={(event) => event.currentTarget.select()}
          />
          {canCopy && (
            <Button type='button' variant='outline' onClick={() => void handleCopy()}>
              {copied ? copy.settings.tokens.copiedButton : copy.settings.tokens.copyButton}
            </Button>
          )}
        </div>
        {(!canCopy || copyFailed) && (
          <p className='text-xs text-muted-foreground'>{copy.settings.tokens.copyHint}</p>
        )}
        <p className='text-sm font-medium text-destructive'>{copy.settings.tokens.revealWarning}</p>
        <p className='text-sm text-muted-foreground'>{copy.settings.tokens.privacyWarning}</p>
      </div>

      <DialogFooter>
        <Button type='button' onClick={onDone}>
          {copy.settings.tokens.doneButton}
        </Button>
      </DialogFooter>
    </>
  );
}
