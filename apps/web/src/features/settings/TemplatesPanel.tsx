import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TemplateBlockDto, TemplateDto } from '@lockin/shared';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../auth/AuthProvider';
import { todayFor } from '../../lib/dates';
import { useNavigate } from 'react-router-dom';
import { useApplyFormat } from '../formats/useApplyFormat';

const blank = (): TemplateBlockDto => ({
  title: '',
  categoryId: null,
  plannedMin: 30,
  fixedStart: null,
  notes: '',
});

function TemplateEditor({ t, onDone }: { t: TemplateDto; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const cats = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const [name, setName] = useState(t.name);
  const [rows, setRows] = useState<TemplateBlockDto[]>(t.blocks.length ? t.blocks : [blank()]);
  const set = (i: number, p: Partial<TemplateBlockDto>) =>
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const swap = (i: number, j: number) =>
    setRows((rs) => rs.map((x, k) => (k === i ? rs[j]! : k === j ? rs[i]! : x)));
  const save = useMutation({
    mutationFn: () => planningApi.patchTemplate(t.id, { name: name.trim(), blocks: rows }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.show('Day format saved');
      onDone();
    },
    onError: (e) => toast.show(e instanceof HttpError ? e.message : 'Could not save', { tone: 'error' }),
  });
  const input = 'h-9 w-full rounded-md border border-line bg-surface px-2 text-sm';
  return (
    <div className="space-y-3 border-t border-line-2 p-4">
      <label className="block max-w-sm space-y-1 text-sm font-medium">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={input} />
      </label>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1">Block</th>
              <th className="py-1">Category</th>
              <th className="py-1 text-right">Planned (min)</th>
              <th className="py-1">Fixed start</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="py-1 pr-2">
                  <input
                    aria-label="Block title"
                    value={r.title}
                    onChange={(e) => set(i, { title: e.target.value })}
                    maxLength={120}
                    className={input}
                  />
                </td>
                <td className="py-1 pr-2">
                  <select
                    aria-label="Category"
                    value={r.categoryId ?? ''}
                    onChange={(e) => set(i, { categoryId: e.target.value || null })}
                    className={input}
                  >
                    <option value="">No category</option>
                    {(cats.data ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="w-28 py-1 pr-2">
                  <input
                    aria-label="Planned minutes"
                    type="number"
                    min={0}
                    max={1440}
                    step={5}
                    value={r.plannedMin ?? ''}
                    onChange={(e) =>
                      set(i, {
                        plannedMin:
                          e.target.value === '' ? null : Math.max(0, Math.min(1440, Number(e.target.value))),
                      })
                    }
                    className={`${input} text-right`}
                  />
                </td>
                <td className="w-32 py-1 pr-2">
                  <input
                    aria-label="Fixed start"
                    type="time"
                    value={r.fixedStart ?? ''}
                    onChange={(e) => set(i, { fixedStart: e.target.value || null })}
                    className={input}
                  />
                </td>
                <td className="py-1 whitespace-nowrap">
                  {([-1, 1] as const).map((by) => (
                    <button
                      key={by}
                      onClick={() => swap(i, i + by)}
                      disabled={i + by < 0 || i + by >= rows.length}
                      className="inline-grid size-8 place-items-center rounded-md text-muted hover:text-ink disabled:opacity-30"
                      aria-label={by < 0 ? 'Move block up' : 'Move block down'}
                    >
                      {by < 0 ? '↑' : '↓'}
                    </button>
                  ))}
                  <button
                    onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}
                    className="inline-grid size-8 place-items-center rounded-md text-muted hover:text-bad"
                    aria-label="Remove block"
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setRows((rs) => [...rs, blank()])}>
          Add block
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!name.trim()}>
          Save day format
        </Button>
      </div>
    </div>
  );
}

export function TemplatesPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: qk.templates, queryFn: planningApi.templates });
  const { user } = useAuth();
  const navigate = useNavigate();
  const use = useApplyFormat(todayFor(user?.timezone), () => navigate('/today'));
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const onErr = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Something went wrong', { tone: 'error' });
  const add = useMutation({
    mutationFn: (name: string) => planningApi.addTemplate({ name, blocks: [] }),
    onSuccess: (t) => {
      setNewName('');
      qc.invalidateQueries({ queryKey: qk.templates });
      setOpen(t.id);
    },
    onError: onErr,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: qk.templates });
  const create = ({ name, blocks }: Pick<TemplateDto, 'name' | 'blocks'>) =>
    planningApi.addTemplate({ name, blocks }).then(refresh, onErr);
  const del = useMutation({
    mutationFn: (t: TemplateDto) => planningApi.deleteTemplate(t.id),
    onSuccess: (_r, t) => {
      refresh();
      toast.show(`Deleted "${t.name}"`, { ms: 10_000, action: { label: 'Undo', run: () => create(t) } });
    },
    onError: onErr,
  });
  /** "Exam day" → "Exam day 2", then 3…: names must be unique. */
  const copyName = (name: string) => {
    const taken = new Set(list.data?.map((t) => t.name.toLowerCase()));
    let n = 2;
    while (taken.has(`${name.slice(0, 56)} ${n}`.toLowerCase())) n++;
    return `${name.slice(0, 56)} ${n}`;
  };

  return (
    <section className="max-w-4xl space-y-4">
      <p className="text-sm text-muted">
        Every day is different. Build the kinds of day you have, such as a class day, a match day or an exam
        day, and put one on any date with one tap. You can also plan a day on Today and press "Save as day
        format". Changing or deleting a format never touches days you already planned.
      </p>
      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (newName.trim()) add.mutate(newName.trim());
        }}
      >
        <label className="flex-1 space-y-1.5 text-sm font-medium">
          New day format
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={60}
            placeholder="Name this kind of day"
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm font-normal"
          />
        </label>
        <Button type="submit" loading={add.isPending} disabled={!newName.trim()}>
          Create
        </Button>
      </form>
      {list.isLoading ? (
        <div className="h-32 animate-pulse rounded-xl bg-line-2" />
      ) : !list.data?.length ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          No day formats yet. Name your first kind of day above.
        </p>
      ) : (
        <ul className="space-y-2">
          {list.data.map((t) => (
            <li key={t.id} className="rounded-xl border border-line bg-surface">
              <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-40 flex-1">
                  <p className="truncate font-medium">{t.name}</p>
                  <p className="text-xs text-muted">
                    {t.blocks.length} blocks ·{' '}
                    {Math.round((t.blocks.reduce((a, b) => a + (b.plannedMin ?? 0), 0) / 60) * 10) / 10} h
                    planned
                  </p>
                </div>
                <Button
                  onClick={() => use.mutate({ format: t })}
                  disabled={!t.blocks.length || use.isPending}
                  aria-label={`Use ${t.name} today`}
                >
                  Use today
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setOpen(open === t.id ? null : t.id)}
                  aria-expanded={open === t.id}
                >
                  {open === t.id ? 'Close' : 'Edit'}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => create({ name: copyName(t.name), blocks: t.blocks })}
                  aria-label={`Duplicate ${t.name}`}
                >
                  Duplicate
                </Button>
                <Button
                  variant="ghost"
                  className="text-bad"
                  onClick={() => del.mutate(t)}
                  aria-label={`Delete ${t.name}`}
                >
                  Delete
                </Button>
              </div>
              {open === t.id && <TemplateEditor t={t} onDone={() => setOpen(null)} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
