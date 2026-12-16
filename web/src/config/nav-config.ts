import { NavGroup } from '@/types';

/**
 * Navigation configuration
 *
 * This configuration is used for both the sidebar navigation and Cmd+K bar.
 * Items are organized into groups, each rendered with a SidebarGroupLabel.
 * Finance items point at the read-only dashboard pages; their visible
 * titles resolve through `titleKey` against the locale dictionary
 * (the English `title` remains the fallback/filter key).
 */
/**
 * Admin-only nav group, kept OUT of the static `navGroups` above:
 * the sidebar appends it only when the signed-in user's `isAdmin`
 * flag is set (derived from the route context in dashboard.tsx), so
 * non-admins never see the entry. The command palette builds its
 * items through the same role gate (palette-items.ts) rather than
 * reading this config directly.
 */
export const adminNavGroup: NavGroup = {
  labelKey: 'groupAdmin',
  label: 'Admin',
  items: [
    {
      titleKey: 'adminInvites',
      title: 'Invites',
      url: '/dashboard/admin/invites',
      icon: 'teams',
      isActive: false,
      items: []
    }
  ]
};

export const navGroups: NavGroup[] = [
  {
    labelKey: 'groupFinance',
    label: 'Finance',
    items: [
      {
        titleKey: 'dashboard',
        title: 'Dashboard',
        url: '/dashboard/overview',
        icon: 'dashboard',
        isActive: false,
        shortcut: ['d', 'd'],
        items: []
      },
      {
        titleKey: 'transactions',
        title: 'Transactions',
        url: '/dashboard/transactions',
        icon: 'page',
        shortcut: ['t', 't'],
        isActive: false,
        items: []
      },
      {
        titleKey: 'analytics',
        title: 'Analytics',
        url: '/dashboard/analytics',
        icon: 'trendingUp' as const,
        shortcut: ['a', 'a'],
        isActive: false,
        items: []
      },
      {
        titleKey: 'budgets',
        title: 'Budgets',
        url: '/dashboard/budgets',
        icon: 'circleCheck',
        shortcut: ['b', 'b'],
        isActive: false,
        items: []
      }
      // Settings intentionally absent: it is reached from the
      // account menu in the sidebar footer, the one place identity
      // and account actions live.
    ]
  }
];
