import { createFileRoute } from '@tanstack/react-router';
import { ProfileSettings } from '@/features/settings/components/profile-settings';

// The head title is the static SSR fallback; ProfileSettings replaces
// it with the localized document title after mount (Task 12 pattern,
// since route head options cannot read the locale cookie).
export const Route = createFileRoute('/dashboard/settings/profile')({
  head: () => ({ meta: [{ title: 'SpendSense: Profile settings' }] }),
  component: () => <ProfileSettings />
});
