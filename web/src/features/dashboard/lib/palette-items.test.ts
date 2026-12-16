import { describe, expect, it } from 'vitest';

import { getWebCopy } from '@/lib/i18n';

import { buildPaletteItems, type PaletteItemDef } from './palette-items';

const pageUrls = (items: PaletteItemDef[]): string[] =>
  items.flatMap((item) => (item.kind === 'page' ? [item.url] : []));

describe('buildPaletteItems', () => {
  it('includes finance pages and settings subpages for non-admins, without the admin page', () => {
    const copy = getWebCopy('en');
    const items = buildPaletteItems({ copy, locale: 'en', isAdmin: false, isDark: false });
    const urls = pageUrls(items);

    expect(urls).toContain('/dashboard/overview');
    expect(urls).toContain('/dashboard/transactions');
    expect(urls).toContain('/dashboard/analytics');
    expect(urls).toContain('/dashboard/budgets');
    expect(urls).toContain('/dashboard/settings/profile');
    expect(urls).toContain('/dashboard/settings/account');
    expect(urls).toContain('/dashboard/settings/appearance');
    expect(urls).toContain('/dashboard/settings/notifications');
    expect(urls).not.toContain('/dashboard/admin/invites');
    // Settings itself is reached via its subpages and the account
    // menu; there is no bare settings landing item any more.
    expect(urls).not.toContain('/dashboard/settings');
  });

  it('includes the admin invites page only for admins', () => {
    const copy = getWebCopy('en');
    const adminItems = buildPaletteItems({ copy, locale: 'en', isAdmin: true, isDark: false });
    expect(pageUrls(adminItems)).toContain('/dashboard/admin/invites');
    const invites = adminItems.find(
      (item): item is Extract<PaletteItemDef, { kind: 'page' }> =>
        item.kind === 'page' && item.url === '/dashboard/admin/invites'
    );
    expect(invites?.name).toBe(copy.nav.adminInvites);
    expect(invites?.section).toBe(copy.nav.groupAdmin);
  });

  it('localizes page names from the active copy', () => {
    const copy = getWebCopy('id');
    const items = buildPaletteItems({ copy, locale: 'id', isAdmin: false, isDark: true });
    const transactions = items.find(
      (item): item is Extract<PaletteItemDef, { kind: 'page' }> =>
        item.kind === 'page' && item.url === '/dashboard/transactions'
    );
    expect(transactions?.name).toBe(copy.nav.transactions);
    expect(transactions?.subtitle).toContain(copy.nav.transactions);
  });

  it('offers theme, language, and sign-out actions with locale-aware labels', () => {
    const copy = getWebCopy('en');
    const items = buildPaletteItems({ copy, locale: 'en', isAdmin: false, isDark: false });
    const actions = items.filter(
      (item): item is Extract<PaletteItemDef, { kind: 'action' }> => item.kind === 'action'
    );

    expect(actions.map((a) => a.action)).toEqual(['toggle-theme', 'switch-language', 'sign-out']);
    // Light mode active -> the action offers dark mode, and vice versa.
    expect(actions[0].name).toBe(copy.palette.toggleThemeToDark);
    expect(actions[1]).toMatchObject({ targetLocale: 'id', name: copy.palette.switchLanguageToId });
    expect(actions[2].name).toBe(copy.auth.signOut);
    // The toggle action owns `d d`; the Dashboard page (whose nav
    // config also carries `d d`) must not advertise it.
    expect(actions[0].shortcut).toEqual(['d', 'd']);
    const dashboardItem = items.find(
      (item): item is Extract<PaletteItemDef, { kind: 'page' }> =>
        item.kind === 'page' && item.url === '/dashboard/overview'
    );
    expect(dashboardItem?.shortcut).toBeUndefined();

    const idCopy = getWebCopy('id');
    const darkItems = buildPaletteItems({
      copy: idCopy,
      locale: 'id',
      isAdmin: false,
      isDark: true
    });
    const darkActions = darkItems.filter(
      (item): item is Extract<PaletteItemDef, { kind: 'action' }> => item.kind === 'action'
    );
    expect(darkActions[0].name).toBe(idCopy.palette.toggleThemeToLight);
    expect(darkActions[1]).toMatchObject({ targetLocale: 'en' });
  });
});
