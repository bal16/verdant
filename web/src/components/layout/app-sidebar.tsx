import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar
} from '@/components/ui/sidebar';
import { adminNavGroup, navGroups } from '@/config/nav-config';
import { useFilteredNavGroups } from '@/hooks/use-nav';
import { useLocaleCopy } from '@/lib/locale-context';
import type { WebCopy } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { NavGroup, NavItem } from '@/types';
import { Link, useLocation } from '@tanstack/react-router';
import { Icons } from '../icons';

// Nav styling lives here so ui/sidebar.tsx stays identical to upstream.
// Active = soft pill + medium weight + primary-coloured icon. Hover is the same pill at 30%,
// so a hovered item never reads as a second active one (theme pills are tuned for this).
const itemClass =
  'text-sidebar-foreground/80 hover:bg-sidebar-accent/30 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground data-active:hover:bg-sidebar-accent [&>svg]:text-sidebar-foreground/60 data-active:[&>svg:first-child]:text-sidebar-primary';
// A parent whose child is the current page gets weight + icon colour, but not the pill:
// only the actual page is highlighted, so there's one pill per screen.
const branchActiveClass =
  'font-medium text-sidebar-foreground [&>svg:first-child]:text-sidebar-primary';
const subItemClass =
  'text-sidebar-foreground/80 hover:bg-sidebar-accent/30 hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground data-active:hover:bg-sidebar-accent';
// 4px horizontal padding on the icon rail lets 32px buttons fit the 2.375rem rail
const railPadding = 'group-data-[collapsible=icon]:px-1';

function resolveNavTitle(item: NavItem, copy: WebCopy): string {
  return item.titleKey ? copy.nav[item.titleKey] : item.title;
}

export default function AppSidebar({ isAdmin = false }: { isAdmin?: boolean }) {
  const { copy } = useLocaleCopy();
  const { pathname } = useLocation();
  const filteredGroups = useFilteredNavGroups(navGroups);
  // Admin entry is appended by role (from the dashboard route
  // context), never part of the static public config.
  const visibleGroups = isAdmin ? [...filteredGroups, adminNavGroup] : filteredGroups;
  const activeUrl = getActiveUrl(pathname, visibleGroups);

  return (
    <Sidebar collapsible='icon' variant='inset'>
      <SidebarHeader className={railPadding}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size='lg'
              render={<Link to='/dashboard/overview' aria-label={copy.nav.dashboard} />}
            >
              <div className='flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'>
                <Icons.logo className='size-4' />
              </div>
              <div className='grid flex-1 text-left text-sm leading-tight'>
                <span className='truncate font-medium'>SpendSense</span>
                <span className='truncate text-xs text-muted-foreground'>{copy.nav.dashboard}</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className='overflow-x-hidden'>
        {visibleGroups.map((group) => (
          <SidebarGroup key={group.labelKey ?? group.label} className={railPadding}>
            {(group.labelKey || group.label) && (
              // The rail hides labels by pulling them up over the previous group's last item
              // (-mt-8 + opacity-0); without pointer-events-none they swallow its clicks
              <SidebarGroupLabel className='group-data-[collapsible=icon]:pointer-events-none'>
                {group.labelKey ? copy.nav[group.labelKey] : group.label}
              </SidebarGroupLabel>
            )}
            <SidebarMenu className='gap-0.5'>
              {group.items.map((item) => (
                <NavMainItem key={item.title} item={item} activeUrl={activeUrl} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className={railPadding}>
        <SidebarSettingsLink />
      </SidebarFooter>
    </Sidebar>
  );
}

function matchesPath(pathname: string, url: string) {
  return pathname === url || (url !== '/' && url !== '#' && pathname.startsWith(`${url}/`));
}

// The current page's nav link: the longest URL that matches, so /dashboard/workspaces/team
// highlights Teams only, not Workspaces too, while /dashboard/product/1 still highlights Product.
function getActiveUrl(pathname: string, groups: NavGroup[]) {
  const urls = groups.flatMap((group) =>
    group.items.flatMap((item) => [item.url, ...(item.items ?? []).map((child) => child.url)])
  );
  return urls.reduce<string | undefined>(
    (best, url) => (matchesPath(pathname, url) && url.length > (best?.length ?? 0) ? url : best),
    undefined
  );
}

function NavMainItem({ item, activeUrl }: { item: NavItem; activeUrl?: string }) {
  const { copy } = useLocaleCopy();
  const title = resolveNavTitle(item, copy);
  const { state, isMobile, setOpenMobile } = useSidebar();
  const Icon = item.icon ? Icons[item.icon] : Icons.logo;
  const children = item.items ?? [];
  const closeMobile = () => setOpenMobile(false);

  if (children.length === 0) {
    const active = item.url === activeUrl;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={
            <Link to={item.url} aria-label={title} aria-current={active ? 'page' : undefined} />
          }
          tooltip={title}
          isActive={active}
          className={itemClass}
          onClick={closeMobile}
        >
          <Icon />
          <span>{title}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  const hasActiveChild = children.some((child) => child.url === activeUrl);

  // The icon rail hides sub-items, so a group opens its links in a menu to the right instead
  if (state === 'collapsed' && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                tooltip={title}
                isActive={hasActiveChild}
                className={cn(
                  itemClass,
                  'data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground'
                )}
              />
            }
          >
            <Icon />
            <span>{title}</span>
          </DropdownMenuTrigger>
          {/* sideOffset 16 clears the rail's own padding so the menu doesn't touch the panel */}
          <DropdownMenuContent
            side='right'
            align='start'
            sideOffset={16}
            className='w-auto min-w-56 p-0 shadow-lg'
          >
            <DropdownMenuGroup className='border-b px-2.5 py-2'>
              <DropdownMenuLabel className='flex items-center gap-2 p-0 text-sm text-foreground'>
                <Icon className='size-4 text-muted-foreground' />
                {title}
                <span className='ml-auto text-xs font-normal text-muted-foreground tabular-nums'>
                  {children.length}
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuGroup className='max-h-96 overflow-y-auto p-1'>
              {children.map((child) => {
                const ChildIcon = child.icon ? Icons[child.icon] : null;
                const active = child.url === activeUrl;
                return (
                  <DropdownMenuItem
                    key={child.titleKey ?? child.title}
                    render={
                      <Link
                        to={child.url}
                        aria-label={child.titleKey ? copy.nav[child.titleKey] : child.title}
                        aria-current={active ? 'page' : undefined}
                      />
                    }
                    className={cn(
                      '[&_svg]:text-muted-foreground',
                      active && 'bg-accent font-medium text-accent-foreground'
                    )}
                  >
                    {ChildIcon && <ChildIcon />}
                    {child.titleKey ? copy.nav[child.titleKey] : child.title}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  const branchActive = hasActiveChild && item.url !== activeUrl;

  return (
    <Collapsible defaultOpen={item.isActive || hasActiveChild} render={<SidebarMenuItem />}>
      <CollapsibleTrigger
        render={
          <SidebarMenuButton
            tooltip={title}
            isActive={item.url === activeUrl}
            className={cn('group/collapsible', itemClass, branchActive && branchActiveClass)}
          />
        }
      >
        {item.icon && <Icon />}
        <span>{title}</span>
        <Icons.chevronRight className='ml-auto transition-transform duration-200 group-data-panel-open/collapsible:rotate-90' />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub className='gap-0.5 py-1'>
          {children.map((child) => {
            const active = child.url === activeUrl;
            return (
              <SidebarMenuSubItem key={child.titleKey ?? child.title}>
                <SidebarMenuSubButton
                  render={
                    <Link
                      to={child.url}
                      aria-label={child.titleKey ? copy.nav[child.titleKey] : child.title}
                      aria-current={active ? 'page' : undefined}
                    />
                  }
                  isActive={active}
                  className={subItemClass}
                  onClick={closeMobile}
                >
                  <span>{child.titleKey ? copy.nav[child.titleKey] : child.title}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            );
          })}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

function SidebarSettingsLink() {
  const { copy } = useLocaleCopy();
  // No signed-in user exists until the auth backend lands, so the footer is a
  // plain Settings link instead of the template's user menu.
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size='lg'
          render={<Link to='/dashboard/settings/profile' aria-label={copy.nav.settings} />}
          tooltip={copy.nav.settings}
        >
          <div className='flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground'>
            <Icons.settings className='size-4' />
          </div>
          <div className='grid flex-1 text-left text-sm leading-tight'>
            <span className='truncate font-medium'>{copy.nav.settings}</span>
            <span className='truncate text-xs text-muted-foreground'>
              {copy.nav.settingsSubtitle}
            </span>
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
