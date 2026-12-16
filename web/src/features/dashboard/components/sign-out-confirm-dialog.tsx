import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { authKeys } from '@/features/auth/api/queries';
import { authClient } from '@/lib/auth-client';
import { useLocaleCopy } from '@/lib/locale-context';

/**
 * The single sign-out confirmation for the dashboard. Both call
 * sites that can end a session — the sidebar account menu and the
 * command palette action — open this dialog instead of signing out
 * immediately, so a stray click or Enter press in the palette can
 * never silently end the session. Cancel (including Escape and
 * backdrop dismissal) is the safe default path.
 */
export function SignOutConfirmDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { copy } = useLocaleCopy();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleConfirm = async () => {
    setIsSigningOut(true);
    const { error } = await authClient.signOut();
    if (error) {
      // Session may still be valid; close and stay put so the user
      // can retry instead of bouncing off the sign-in redirect.
      toast.error(copy.auth.signOutFailed);
      setIsSigningOut(false);
      onOpenChange(false);
      return;
    }
    // The root beforeLoad caches the user with staleTime 'static';
    // drop that entry so guards re-resolve as anonymous.
    queryClient.removeQueries({ queryKey: authKeys.user });
    onOpenChange(false);
    await navigate({ to: '/auth/sign-in' });
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.auth.signOutConfirmTitle}</AlertDialogTitle>
          <AlertDialogDescription>{copy.auth.signOutConfirmDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{copy.common.cancel}</AlertDialogCancel>
          <Button
            type='button'
            variant='destructive'
            disabled={isSigningOut}
            onClick={() => void handleConfirm()}
          >
            {copy.auth.signOut}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
