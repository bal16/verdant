import { createFileRoute } from '@tanstack/react-router';
import { AccountSettings } from '@/features/settings/components/account-settings';

// The head title is the static SSR fallback; AccountSettings replaces
// it with the localized document title after mount (Task 12 pattern,
// since route head options cannot read the locale cookie).
export const Route = createFileRoute('/dashboard/settings/account')({
  head: () => ({ meta: [{ title: 'SpendSense: Account settings' }] }),
  component: () => <AccountSettings />
});
