import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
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
import { getUserInitials } from '@/features/dashboard/lib/user-initials';
import { useFilteredNavGroups } from '@/hooks/use-nav';
import { useLocaleCopy } from '@/lib/locale-context';
import type { WebCopy } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { NavGroup, NavItem } from '@/types';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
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

/** Identity subset the sidebar footer needs; structurally the session user. */
export interface SidebarUserSummary {
  name: string;
  email: string;
  isAdmin: boolean;
}

export default function AppSidebar({
  user,
  onSignOutRequest
}: {
  user: SidebarUserSummary;
  onSignOutRequest: () => void;
}) {
  const { copy } = useLocaleCopy();
  const { pathname } = useLocation();
  const filteredGroups = useFilteredNavGroups(navGroups);
  // Admin entry is appended by role (from the dashboard route
  // context), never part of the static public config.
  const visibleGroups = user.isAdmin ? [...filteredGroups, adminNavGroup] : filteredGroups;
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
                <svg
                  viewBox='0 0 256 256'
                  className='size-4'
                  fill='currentColor'
                  aria-hidden='true'
                >
                  <path d='M52 64 H100 L128 132 L156 64 H204 L146 192 H110 Z' />
                </svg>
              </div>
              <div className='grid flex-1 text-left text-sm leading-tight'>
                <span className='truncate font-medium'>Verdant</span>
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
        <SidebarAccountMenu user={user} onSignOutRequest={onSignOutRequest} />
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

/**
 * Footer account card: the one place identity and session actions
 * live. Settings is reached from this menu only (it was removed
 * from the Finance nav group to end the duplicate entry), and
 * Sign out opens the shared confirmation dialog instead of acting
 * immediately. In the collapsed rail only the avatar remains and
 * the menu pops out to the side.
 */
function SidebarAccountMenu({
  user,
  onSignOutRequest
}: {
  user: SidebarUserSummary;
  onSignOutRequest: () => void;
}) {
  const { copy } = useLocaleCopy();
  const navigate = useNavigate();
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const initials = getUserInitials(user.name, user.email);
  const UserIcon = Icons.user;
  const SettingsIcon = Icons.settings;
  const LogoutIcon = Icons.logout;
  const ChevronDownIcon = Icons.chevronDown;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size='lg'
                tooltip={collapsed ? `${user.name} — ${user.email}` : undefined}
                aria-label={`${user.name} — ${user.email}`}
                className='data-popup-open:bg-sidebar-accent'
              />
            }
          >
            <div className='flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground'>
              {initials ?? <UserIcon className='size-4' />}
            </div>
            {!collapsed && (
              <>
                <div className='grid min-w-0 flex-1 text-left text-sm leading-tight'>
                  <span className='flex min-w-0 items-center gap-1.5'>
                    <span className='truncate font-medium'>{user.name}</span>
                    {user.isAdmin && (
                      <span className='shrink-0 rounded-full bg-sidebar-primary/15 px-1.5 py-px text-[10px] font-medium text-sidebar-primary'>
                        {copy.settings.profile.adminBadge}
                      </span>
                    )}
                  </span>
                  <span className='truncate text-xs text-muted-foreground'>{user.email}</span>
                </div>
                <ChevronDownIcon className='ml-auto size-4 shrink-0 text-muted-foreground' />
              </>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={collapsed ? 'right' : 'top'}
            align={collapsed ? 'end' : 'start'}
            sideOffset={collapsed ? 16 : 8}
            className='w-auto min-w-56 p-1 shadow-lg'
          >
            <DropdownMenuItem onClick={() => void navigate({ to: '/dashboard/settings/profile' })}>
              <SettingsIcon className='mr-2 size-4' />
              {copy.nav.settings}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onSignOutRequest}>
              <LogoutIcon className='mr-2 size-4' />
              {copy.auth.signOut}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
