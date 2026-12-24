import { Link } from 'react-router-dom';
import { HIDEABLE_PAGES, type HideablePage } from '@lockin/shared';
import { accountApi } from '../../api/account';
import { useAuth } from '../../auth/AuthProvider';
import { NAV } from '../../components/layout/nav';
import { Button } from '../../components/ui/Button';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { EditableText } from '../../components/ui/Editable';
import { isHidden } from '../../lib/pages';
import { AddCategory } from '../sections/AddCategory';
import { IconPicker } from '../sections/IconPicker';
import { useCategories } from '../sections/useCategories';
import { useUpdateMe } from './useMe';

/** Everything about the menu: your own categories, and which of the app's pages you want to see. */
export function CategoriesPanel() {
  return (
    <div className="max-w-2xl space-y-8">
      <MyCategories />
      <Pages />
    </div>
  );
}

function MyCategories() {
  const { items, isLoading, patch, remove, move } = useCategories();
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-semibold">Your categories</h2>
        <p className="text-sm text-muted">
          Add anything you care about: a subject, a hobby, a side project. Each one gets its own page and
          colours its blocks on Today.
        </p>
      </div>
      <div className="rounded-xl border border-line bg-surface p-4">
        <AddCategory />
      </div>
      {isLoading ? (
        <div className="h-32 animate-pulse rounded-xl bg-line-2" />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          No categories yet. Add your first one above.
        </p>
      ) : (
        <ul className="divide-y divide-line-2 rounded-xl border border-line bg-surface">
          {items.map((c, i) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <IconPicker
                icon={c.icon ?? ''}
                color={c.color}
                label={`Icon for ${c.name}`}
                onPick={(icon) => patch.mutate({ id: c.id, icon })}
              />
              <input
                type="color"
                value={c.color}
                aria-label={`Colour for ${c.name}`}
                onChange={(e) => patch.mutate({ id: c.id, color: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded border border-line bg-surface p-0.5"
              />
              <span className="min-w-32 flex-1">
                <EditableText
                  value={c.name}
                  label={`Name of ${c.name}`}
                  maxLength={30}
                  onCommit={(v) => v.trim() && patch.mutate({ id: c.id, name: v.trim() })}
                />
              </span>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={Boolean(c.inSidebar)}
                  onChange={(e) => patch.mutate({ id: c.id, inSidebar: e.target.checked })}
                  aria-label={`Show ${c.name} in the menu`}
                  className="size-4 accent-board dark:accent-gold"
                />
                In menu
              </label>
              <span className="flex">
                <Button
                  variant="ghost"
                  className="px-2"
                  disabled={i === 0}
                  onClick={() => move(c.id, -1)}
                  aria-label={`Move ${c.name} up`}
                >
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  className="px-2"
                  disabled={i === items.length - 1}
                  onClick={() => move(c.id, 1)}
                  aria-label={`Move ${c.name} down`}
                >
                  ↓
                </Button>
              </span>
              <ConfirmButton
                label="Delete"
                name={c.name}
                question="Delete it with its list and notes? Your past days stay."
                onConfirm={() => remove.mutate(c.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Pages() {
  const { user } = useAuth();
  const save = useUpdateMe(accountApi.patchSettings);
  const toggle = (page: HideablePage, show: boolean) =>
    save.mutate({
      hiddenPages: HIDEABLE_PAGES.filter((p) => (p === page ? !show : isHidden(user, p))),
    });
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-semibold">Pages in your menu</h2>
        <p className="text-sm text-muted">
          Untick what you don't use. Nothing is deleted, and you can tick it again any time. Your{' '}
          <Link to="/settings/templates" className="font-medium underline underline-offset-4">
            day formats
          </Link>{' '}
          are separate.
        </p>
      </div>
      <ul className="grid gap-1 rounded-xl border border-line bg-surface p-3 sm:grid-cols-2">
        {NAV.map((n) =>
          n.page ? (
            <li key={n.to}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium hover:bg-line-2">
                <input
                  type="checkbox"
                  checked={!isHidden(user, n.page)}
                  disabled={save.isPending}
                  onChange={(e) => toggle(n.page!, e.target.checked)}
                  className="size-4 accent-board dark:accent-gold"
                />
                {n.icon}
                {n.label}
              </label>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
