import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';

import { authKeys } from '@/features/auth/api/queries';
import { authClient } from '@/lib/auth-client';
import type { WebLocale } from '@/lib/i18n';
import { setLocaleCookie, useLocaleCopy } from '@/lib/locale-context';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';
import { Breadcrumbs } from '../breadcrumbs';
import SearchInput from '../search-input';
import { ThemeSelector } from '../themes/theme-selector';
import { ThemeModeToggle } from '../themes/theme-mode-toggle';
import { SidebarToggle } from './sidebar-toggle';

// Minimal locale toggle next to the theme controls: writes the
// `spendsense_locale` cookie and reloads so SSR re-renders in the
// new locale (root loader owns the read).
function LocaleToggle() {
  const { copy, locale } = useLocaleCopy();
  const options: WebLocale[] = ['en', 'id'];
  return (
    <div role='group' aria-label={copy.locale.label} className='flex items-center gap-0.5'>
      {options.map((option) => (
        <Button
          key={option}
          type='button'
          variant='ghost'
          size='sm'
          aria-pressed={locale === option}
          className={cn('px-1.5', locale === option && 'bg-accent font-semibold')}
          onClick={() => {
            if (locale !== option) {
              setLocaleCookie(option);
            }
          }}
        >
          {copy.locale[option]}
        </Button>
      ))}
    </div>
  );
}

export default function Header() {
  const { copy } = useLocaleCopy();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    const { error } = await authClient.signOut();
    if (error) {
      // Session may still be valid; stay put so the user can retry instead
      // of bouncing off the sign-in page's signed-in redirect.
      setIsSigningOut(false);
      return;
    }
    // The root beforeLoad caches the user with staleTime 'static'; drop
    // that entry so guards re-resolve as anonymous after sign-out.
    queryClient.removeQueries({ queryKey: authKeys.user });
    await navigate({ to: '/auth/sign-in' });
  };

  return (
    <header className='flex h-14 shrink-0 items-center gap-3 border-b px-3 md:px-4'>
      <div className='flex min-w-0 flex-1 items-center'>
        <SidebarToggle />
        <Separator
          orientation='vertical'
          className='mr-3 ml-1.5 data-vertical:h-4 data-vertical:self-center'
        />
        <Breadcrumbs />
      </div>

      <div className='flex shrink-0 items-center gap-1'>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          disabled={isSigningOut}
          onClick={() => void handleSignOut()}
        >
          {copy.auth.signOut}
        </Button>
        <LocaleToggle />
        <SearchInput />
        <ThemeModeToggle />
        <div className='hidden sm:block'>
          <ThemeSelector />
        </div>
      </div>
    </header>
  );
}
