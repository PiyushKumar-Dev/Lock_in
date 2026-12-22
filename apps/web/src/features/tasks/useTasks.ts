import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import type { TaskDto, TaskInput, TaskPatch } from '@lockin/shared';
import { HttpError } from '../../api/client';
import { trackingApi, tk, type TaskPage } from '../../api/tracking';
import { useToast } from '../../components/feedback/Toast';

const UNDO_MS = 6000;

type Cached = TaskPage | InfiniteData<TaskPage> | undefined;

/** Apply fn to every cached task list (plain pages and infinite lists alike). */
function mapCached(c: Cached, fn: (items: TaskDto[]) => TaskDto[]): Cached {
  if (!c) return c;
  if ('pages' in c) return { ...c, pages: c.pages.map((p) => ({ ...p, items: fn(p.items) })) };
  return { ...c, items: fn(c.items) };
}

/** Task mutations with optimistic updates across every task list on screen; scores refresh afterwards. */
export function useTaskActions() {
  const qc = useQueryClient();
  const toast = useToast();

  const optimistic = async (fn: (items: TaskDto[]) => TaskDto[]) => {
    await qc.cancelQueries({ queryKey: tk.allTasks });
    const snap = qc.getQueriesData<Cached>({ queryKey: tk.allTasks });
    qc.setQueriesData<Cached>({ queryKey: tk.allTasks }, (c) => mapCached(c, fn));
    return { snap };
  };
  const rollback =
    (label: string) => (err: unknown, _v: unknown, ctx?: { snap: Array<[readonly unknown[], Cached]> }) => {
      ctx?.snap.forEach(([key, data]) => qc.setQueryData(key, data));
      toast.show(err instanceof HttpError ? err.message : `Couldn't ${label}. Check your connection.`, {
        tone: 'error',
      });
    };
  const settle = () => {
    for (const key of [tk.allTasks, ['day'], ['range'], tk.summary, ['streak'], ['heatmap']])
      qc.invalidateQueries({ queryKey: key });
  };

  const add = useMutation({
    mutationFn: (t: TaskInput) => trackingApi.addTask(t),
    onError: rollback('add the task'),
    onSettled: settle,
  });
  const patch = useMutation({
    mutationFn: ({ id, p }: { id: string; p: TaskPatch }) => trackingApi.patchTask(id, p),
    onMutate: ({ id, p }) =>
      optimistic((items) =>
        items.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t, ...p } as TaskDto;
          if (p.done === true) next.missed = false;
          if (p.missed === true) next.done = false;
          return next;
        }),
      ),
    onError: rollback('update the task'),
    onSettled: settle,
  });
  const remove = useMutation({
    mutationFn: (id: string) => trackingApi.deleteTask(id),
    onError: rollback('delete the task'),
    onSettled: settle,
  });

  /**
   * Delete with Undo: the task disappears at once, but the server delete is sent only after the toast's
   * 6 seconds are up. Undo cancels the timer and puts the task back. (If the page is closed first, the
   * delete is simply never sent, which is the safe way round.)
   */
  const removeWithUndo = async (id: string) => {
    const { snap } = await optimistic((items) => items.filter((t) => t.id !== id));
    const title = snap
      .flatMap(([, c]) => (c ? ('pages' in c ? c.pages.flatMap((p) => p.items) : c.items) : []))
      .find((t) => t.id === id)?.title;
    const timer = setTimeout(() => remove.mutate(id), UNDO_MS);
    toast.show(`Deleted "${title ?? 'task'}"`, {
      ms: UNDO_MS,
      action: {
        label: 'Undo',
        run: () => {
          clearTimeout(timer);
          snap.forEach(([key, data]) => qc.setQueryData(key, data));
          qc.invalidateQueries({ queryKey: tk.allTasks });
        },
      },
    });
  };

  return {
    add: (t: TaskInput) => add.mutateAsync(t),
    adding: add.isPending,
    patch: (id: string, p: TaskPatch) => patch.mutate({ id, p }),
    remove: (id: string) => void removeWithUndo(id),
  };
}
