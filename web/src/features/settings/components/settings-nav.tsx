import { Icons } from '@/components/icons';
import { useLocaleCopy } from '@/lib/locale-context';
import { cn } from '@/lib/utils';
import { Link, useLocation } from '@tanstack/react-router';

/** Vertical list beside the form on desktop, a scrollable row of tabs above it on smaller screens. */
export function SettingsNav() {
  const { copy } = useLocaleCopy();
  const { pathname } = useLocation();

  const sections = [
    { title: copy.settings.navProfile, url: '/dashboard/settings/profile', icon: Icons.user },
    { title: copy.settings.navAccount, url: '/dashboard/settings/account', icon: Icons.settings },
    {
      title: copy.settings.navAppearance,
      url: '/dashboard/settings/appearance',
      icon: Icons.palette
    },
    {
      title: copy.settings.navNotifications,
      url: '/dashboard/settings/notifications',
      icon: Icons.notification
    },
    { title: copy.settings.navTokens, url: '/dashboard/settings/tokens', icon: Icons.lock }
  ] as const;

  return (
    <nav
      aria-label={copy.nav.settings}
      className='-mx-4 no-scrollbar flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0'
    >
      {sections.map(({ title, url, icon: Icon }) => {
        const active = pathname === url;
        return (
          <Link
            key={url}
            to={url}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm whitespace-nowrap transition-colors',
              'outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              active
                ? 'bg-muted font-medium text-foreground'
                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            )}
          >
            <Icon className='size-4' />
            {title}
          </Link>
        );
      })}
    </nav>
  );
}
