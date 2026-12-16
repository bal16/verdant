import type { WebLocale } from '@/lib/i18n';
import { setLocaleCookie, useLocaleCopy } from '@/lib/locale-context';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';
import { Breadcrumbs } from '../breadcrumbs';
import SearchInput from '../search-input';
import { ThemeModeToggle } from '../themes/theme-mode-toggle';
import { SidebarToggle } from './sidebar-toggle';

// Compact locale toggle: one button showing the active locale code;
// clicking switches to the other locale (cookie write + reload so
// SSR re-renders in the new locale — the root loader owns the read).
// Sign-out deliberately does not live in the header any more: it sits
// in the sidebar account menu (and palette action) behind a
// confirmation dialog, and the single-theme selector was removed
// because only one theme exists to choose.
function LocaleToggle() {
  const { copy, locale } = useLocaleCopy();
  const otherLocale: WebLocale = locale === 'en' ? 'id' : 'en';
  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      aria-label={copy.locale.label}
      className='px-1.5 font-semibold'
      onClick={() => setLocaleCookie(otherLocale)}
    >
      {copy.locale[locale]}
    </Button>
  );
}

export default function Header() {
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
        <LocaleToggle />
        <SearchInput />
        <ThemeModeToggle />
      </div>
    </header>
  );
}
