import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { z } from 'zod';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { authKeys, currentUserQueryOptions } from '@/features/auth/api/queries';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import { useAppForm } from '@/lib/form';
import { useLocaleCopy } from '@/lib/locale-context';
import type { SessionUser } from '@/server/auth/session.server';
import { MAX_PROFILE_NAME_LENGTH, updateMyProfileFn } from '../api/account.functions';
import { SettingsFormActions } from './settings-form-actions';
import { SettingsSection } from './settings-section';

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?'
  );
}

export function ProfileSettings() {
  const { copy } = useLocaleCopy();
  useDocumentTitle(copy.settings.profileDocumentTitle);
  // The root beforeLoad already resolved this query, so the signed-in
  // user's real name/email are available synchronously from cache;
  // the loading branch only covers a cold cache race. A query error
  // is a distinct state (mirrors the account page's sessions error):
  // without it the profile would spin on "loading" forever.
  const userQuery = useQuery(currentUserQueryOptions());

  if (userQuery.isError) {
    return (
      <SettingsSection
        title={copy.settings.profile.title}
        description={copy.settings.profile.description}
      >
        <div className='flex flex-col items-start gap-3'>
          <p role='alert' className='text-sm text-destructive'>
            {copy.common.loadFailed}
          </p>
          <Button type='button' variant='outline' onClick={() => void userQuery.refetch()}>
            {copy.common.retry}
          </Button>
        </div>
      </SettingsSection>
    );
  }

  if (!userQuery.data) {
    return (
      <SettingsSection
        title={copy.settings.profile.title}
        description={copy.settings.profile.description}
      >
        <p className='text-sm text-muted-foreground'>{copy.settings.profile.loading}</p>
      </SettingsSection>
    );
  }

  return <ProfileForm user={userQuery.data} />;
}

function ProfileForm({ user }: { user: SessionUser }) {
  const { copy } = useLocaleCopy();
  const queryClient = useQueryClient();

  // Built in-component so validation messages come from the localized
  // dictionary rather than hardcoded English (zod messages in the old
  // placeholder schema file were the template's, not ours).
  const profileFormSchema = z.object({
    name: z
      .string()
      .trim()
      .min(1, copy.settings.profile.nameRequired)
      .max(MAX_PROFILE_NAME_LENGTH, copy.settings.profile.nameTooLong),
    email: z.string()
  });

  const form = useAppForm({
    defaultValues: { name: user.name, email: user.email },
    validators: { onSubmit: profileFormSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        const updated = await updateMyProfileFn({ data: { name: value.name } });
        formApi.reset({ name: updated.name, email: user.email });
        // The header/root cache holds the old name with infinite
        // staleTime; invalidate so the next read re-resolves it.
        await queryClient.invalidateQueries({ queryKey: authKeys.user });
        toast.success(copy.settings.profile.savedToast);
      } catch {
        toast.error(copy.settings.profile.saveFailedToast);
      }
    }
  });

  return (
    <SettingsSection
      title={copy.settings.profile.title}
      description={copy.settings.profile.description}
    >
      <form.Subscribe selector={(state) => state.values.name}>
        {(name) => (
          <div className='flex items-center gap-4'>
            <Avatar className='size-16'>
              <AvatarFallback className='text-lg'>{initials(name)}</AvatarFallback>
            </Avatar>
            {user.isAdmin && <Badge>{copy.settings.profile.adminBadge}</Badge>}
          </div>
        )}
      </form.Subscribe>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <FieldGroup>
          <form.AppField
            name='name'
            children={(field) => (
              <field.TextField
                label={copy.settings.profile.nameLabel}
                required
                autoComplete='name'
              />
            )}
          />
          <form.AppField
            name='email'
            children={(field) => (
              <field.TextField
                label={copy.settings.profile.emailLabel}
                type='email'
                autoComplete='email'
                disabled
                readOnly
                description={copy.settings.profile.emailDescription}
              />
            )}
          />
          <form.AppForm>
            <SettingsFormActions label={copy.settings.profile.saveButton} />
          </form.AppForm>
        </FieldGroup>
      </form>
    </SettingsSection>
  );
}
