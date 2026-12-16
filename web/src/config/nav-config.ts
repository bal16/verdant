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
      },
      {
        titleKey: 'settings',
        title: 'Settings',
        url: '/dashboard/settings',
        icon: 'settings',
        shortcut: ['s', 's'],
        isActive: false,
        items: []
      }
    ]
  }
];
