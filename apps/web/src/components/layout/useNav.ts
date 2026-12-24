import { useAuth } from '../../auth/AuthProvider';
import { useCategories } from '../../features/sections/useCategories';
import { isHidden } from '../../lib/pages';
import { NAV, type NavItem } from './nav';

/** What this person's menu holds: the app's pages they kept, and the categories they added. */
export function useNav() {
  const { user } = useAuth();
  const { items } = useCategories();
  const pages = NAV.filter((n) => !n.page || !isHidden(user, n.page));
  return {
    group: (g: NavItem['group']) => pages.filter((n) => n.group === g),
    categories: items.filter((c) => c.inSidebar),
  };
}

/** Whether a page is the one being shown, or one below it (/groups/123 belongs to /groups). */
export const isOn = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);
