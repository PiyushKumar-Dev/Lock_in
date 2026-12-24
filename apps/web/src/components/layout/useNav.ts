import { useAuth } from '../../auth/AuthProvider';
import { useCategories } from '../../features/sections/useCategories';
import { isHidden } from '../../lib/pages';
import { NAV } from './nav';

/** What this person's menu holds: the app's pages they kept, and the categories they added. */
export function useNav() {
  const { user } = useAuth();
  const { items } = useCategories();
  return {
    pages: NAV.filter((n) => !n.page || !isHidden(user, n.page)),
    categories: items.filter((c) => c.inSidebar),
  };
}
