import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CategoryDto } from '@lockin/shared';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { EditableText } from '../../components/ui/Editable';

const PALETTE = [
  '#2563eb',
  '#7c3aed',
  '#0f766e',
  '#c11574',
  '#b7791f',
  '#0284c7',
  '#15803d',
  '#ea580c',
  '#64748b',
  '#be123c',
  '#4d7c0f',
  '#6d28d9',
];

export function CategoriesPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const items = list.data ?? [];
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]!);

  const onErr = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Something went wrong', { tone: 'error' });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.categories });
    qc.invalidateQueries({ queryKey: ['day'] });
  };
  const add = useMutation({
    mutationFn: planningApi.addCategory,
    onSuccess: () => {
      setName('');
      setColor(PALETTE[(items.length + 1) % PALETTE.length]!);
      refresh();
    },
    onError: onErr,
  });
  const patch = useMutation({
    mutationFn: ({ id, ...c }: Partial<CategoryDto> & { id: string }) => planningApi.patchCategory(id, c),
    onSuccess: refresh,
    onError: onErr,
  });
  const del = useMutation({ mutationFn: planningApi.deleteCategory, onSuccess: refresh, onError: onErr });

  return (
    <section className="max-w-2xl space-y-4">
      <p className="text-sm text-muted">
        Categories colour your blocks and the timeline. Deleting one keeps its blocks, as "No category".
      </p>
      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate({ name: name.trim(), color });
        }}
      >
        <label className="flex-1 space-y-1.5 text-sm font-medium">
          New category
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            placeholder="e.g. Study, Work, Gym"
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm font-normal"
          />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          Colour
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="block h-10 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1"
          />
        </label>
        <Button type="submit" loading={add.isPending} disabled={!name.trim()}>
          Add
        </Button>
      </form>

      {list.isLoading ? (
        <div className="h-32 animate-pulse rounded-xl bg-line-2" />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          No categories yet. Add your first one above.
        </p>
      ) : (
        <ul className="divide-y divide-line-2 rounded-xl border border-line bg-surface">
          {items.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2">
              <input
                type="color"
                value={c.color}
                aria-label={`Colour for ${c.name}`}
                onChange={(e) => patch.mutate({ id: c.id, color: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded border border-line bg-surface p-0.5"
              />
              <EditableText
                value={c.name}
                label={`Name of ${c.name}`}
                maxLength={30}
                onCommit={(v) => v.trim() && patch.mutate({ id: c.id, name: v.trim() })}
              />
              <Button
                variant="ghost"
                className="text-bad"
                onClick={() => del.mutate(c.id)}
                aria-label={`Delete ${c.name}`}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
