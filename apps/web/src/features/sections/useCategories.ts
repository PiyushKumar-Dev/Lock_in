import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CategoryDto, CategoryPatch } from '@lockin/shared';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { colorAt } from './look';

/**
 * Your categories, and every way to change them. One list feeds the menu, the pickers and Settings,
 * so a change in one place shows everywhere.
 */
export function useCategories() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const items = list.data ?? [];

  const onError = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Could not save. Check your connection.', {
      tone: 'error',
    });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.categories });
    qc.invalidateQueries({ queryKey: ['categoryPage'] });
  };

  /** Adds one to the menu. A name you already have is put back in the menu instead of failing. */
  const add = useMutation({
    mutationFn: ({ name, icon = '', color }: { name: string; icon?: string; color?: string }) => {
      const same = items.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
      return same
        ? planningApi.patchCategory(same.id, { inSidebar: true, ...(icon && { icon }) })
        : planningApi.addCategory({
            name: name.trim(),
            icon,
            color: color ?? colorAt(items.length),
            inSidebar: true,
          });
    },
    onSuccess: refresh,
    onError,
  });

  const patch = useMutation({
    mutationFn: ({ id, ...p }: CategoryPatch & { id: string }) => planningApi.patchCategory(id, p),
    onMutate: ({ id, ...p }) => {
      qc.setQueryData<CategoryDto[]>(qk.categories, (xs) =>
        xs?.map((c) => (c.id === id ? { ...c, ...p } : c)),
      );
    },
    onSettled: refresh,
    onError,
  });

  const remove = useMutation({
    mutationFn: planningApi.deleteCategory,
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ['day'] }); // its blocks now have no category
      qc.invalidateQueries({ queryKey: qk.templates });
    },
    onError,
  });

  const reorder = useMutation({
    mutationFn: planningApi.orderCategories,
    onMutate: (ids) => {
      qc.setQueryData<CategoryDto[]>(qk.categories, (xs) =>
        ids.flatMap((id) => xs?.find((c) => c.id === id) ?? []),
      );
    },
    onSettled: refresh,
    onError,
  });
  const move = (id: string, by: -1 | 1) => {
    const ids = items.map((c) => c.id);
    const from = ids.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    reorder.mutate(ids);
  };

  return { items, isLoading: list.isLoading, add, patch, remove, move };
}
