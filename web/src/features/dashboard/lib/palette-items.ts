import { adminNavGroup, navGroups } from '@/config/nav-config';
import { fillTemplate } from '@/lib/format';
import type { WebCopy, WebLocale } from '@/lib/i18n';

/**
 * Command palette item definitions, built role-aware so the palette
 * never offers a destination the signed-in user cannot open (the
 * admin Invites page included). Pure data only: the palette
 * component maps each definition to its perform action, so sign-out
 * can be routed through the shared confirmation dialog instead of
 * executing inline.
 */
export type PaletteActionId = 'toggle-theme' | 'switch-language' | 'sign-out';

export type PaletteItemDef =
  | {
      kind: 'page';
      id: string;
      name: string;
      section: string;
      subtitle?: string;
      shortcut?: string[];
      url: string;
    }
  | {
      kind: 'action';
      id: string;
      name: string;
      section: string;
      subtitle?: string;
      shortcut?: string[];
      action: PaletteActionId;
      targetLocale?: WebLocale;
    };

export interface BuildPaletteItemsParams {
  copy: WebCopy;
  locale: WebLocale;
  isAdmin: boolean;
  isDark: boolean;
}

const SETTINGS_SUBPAGES: Array<{
  url: string;
  labelKey: 'navProfile' | 'navAccount' | 'navAppearance' | 'navNotifications';
}> = [
  { url: '/dashboard/settings/profile', labelKey: 'navProfile' },
  { url: '/dashboard/settings/account', labelKey: 'navAccount' },
  { url: '/dashboard/settings/appearance', labelKey: 'navAppearance' },
  { url: '/dashboard/settings/notifications', labelKey: 'navNotifications' }
];

export const buildPaletteItems = ({
  copy,
  locale,
  isAdmin,
  isDark
}: BuildPaletteItemsParams): PaletteItemDef[] => {
  const groups = isAdmin ? [...navGroups, adminNavGroup] : navGroups;

  const pageItems: PaletteItemDef[] = groups.flatMap((group) => {
    const section = group.labelKey ? copy.nav[group.labelKey] : (group.label ?? '');
    return group.items.flatMap((item) => {
      const name = item.titleKey ? copy.nav[item.titleKey] : item.title;
      const subtitle = fillTemplate(copy.palette.goTo, { name });
      // Why: `d d` is owned by the toggle-theme action below, so a
      // page carrying the same sequence must not advertise it (the
      // keypress would toggle the theme instead of navigating).
      const pageShortcut = item.shortcut?.join(',') === 'd,d' ? undefined : item.shortcut;
      const own: PaletteItemDef[] =
        item.url !== '#'
          ? [
              {
                kind: 'page',
                id: `page:${item.url}`,
                name,
                section,
                subtitle,
                shortcut: pageShortcut,
                url: item.url
              }
            ]
          : [];
      const children: PaletteItemDef[] = (item.items ?? []).map((child) => {
        const childName = child.title;
        return {
          kind: 'page',
          id: `page:${child.url}`,
          name: childName,
          section: name,
          subtitle: fillTemplate(copy.palette.goTo, { name: childName }),
          shortcut: child.shortcut,
          url: child.url
        };
      });
      return [...own, ...children];
    });
  });

  const settingsItems: PaletteItemDef[] = SETTINGS_SUBPAGES.map((subpage) => {
    const name = copy.settings[subpage.labelKey];
    return {
      kind: 'page',
      id: `page:${subpage.url}`,
      name,
      section: copy.nav.settings,
      subtitle: fillTemplate(copy.palette.goTo, { name }),
      url: subpage.url
    };
  });

  const targetLocale: WebLocale = locale === 'en' ? 'id' : 'en';
  const actionItems: PaletteItemDef[] = [
    {
      kind: 'action',
      id: 'action:toggle-theme',
      name: isDark ? copy.palette.toggleThemeToLight : copy.palette.toggleThemeToDark,
      section: copy.palette.actionsGroup,
      shortcut: ['d', 'd'],
      action: 'toggle-theme'
    },
    {
      kind: 'action',
      id: 'action:switch-language',
      name:
        targetLocale === 'id' ? copy.palette.switchLanguageToId : copy.palette.switchLanguageToEn,
      section: copy.palette.actionsGroup,
      action: 'switch-language',
      targetLocale
    },
    {
      kind: 'action',
      id: 'action:sign-out',
      name: copy.auth.signOut,
      section: copy.palette.actionsGroup,
      subtitle: copy.palette.signOutSubtitle,
      action: 'sign-out'
    }
  ];

  return [...pageItems, ...settingsItems, ...actionItems];
};
