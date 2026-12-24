import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fmtDur, type BlockStatus, type CategoryPageDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { newId, planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { Checklist } from '../../components/ui/Checklist';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { EditableText } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';
import { relDay, shortDate, todayFor } from '../../lib/dates';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { DayNotes } from '../today/DayNotes';
import { ReadoutCard } from '../today/Readout';
import { IconPicker } from './IconPicker';
import { useCategories } from './useCategories';

const STATUS: Record<BlockStatus, [string, string]> = {
  pending: ['Planned', 'text-muted'],
  done: ['Done', 'text-good'],
  partial: ['Partly', 'text-warn'],
  missed: ['Missed', 'text-bad'],
};

export function CategoryPage() {
  const { id = '' } = useParams();
  return <Page key={id} id={id} />; // a fresh page per category, so drafts never carry over
}

function Page({ id }: { id: string }) {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const navigate = useNavigate();
  const cats = useCategories();
  const cat = cats.items.find((c) => c.id === id);
  const page = useSyncedDoc<CategoryPageDto | null>({
    key: qk.categoryPage(id),
    load: () => planningApi.categoryPage(id),
    save: (p) =>
      planningApi.putCategoryPage(id, { notes: p?.notes ?? '', items: p?.items.filter((i) => i.title) }),
    empty: null,
    label: 'this page',
  });

  if (!cat)
    return cats.isLoading ? (
      <div className="h-64 animate-pulse rounded-xl bg-line-2" aria-busy="true" />
    ) : (
      <section className="rounded-xl border border-line bg-surface p-6">
        <h1 className="text-lg font-semibold">This category is gone</h1>
        <p className="mt-1 text-sm text-muted">
          It may have been deleted.{' '}
          <Link to="/today" className="font-medium underline underline-offset-4">
            Back to Today
          </Link>
        </p>
      </section>
    );

  const doc = page.doc;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-3">
        <IconPicker
          icon={cat.icon ?? ''}
          color={cat.color}
          label={`Change the icon of ${cat.name}`}
          onPick={(icon) => cats.patch.mutate({ id, icon })}
        />
        <h1 className="sr-only">{cat.name}</h1>
        <EditableText
          label="Category name"
          value={cat.name}
          maxLength={30}
          onCommit={(v) => v.trim() && cats.patch.mutate({ id, name: v.trim() })}
          className="h-11! max-w-sm flex-1 px-1! text-2xl! font-semibold tracking-tight"
        />
        <input
          type="color"
          value={cat.color}
          aria-label="Colour"
          onChange={(e) => cats.patch.mutate({ id, color: e.target.value })}
          className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-surface p-1"
        />
      </header>

      <section aria-label="Time spent" className="grid grid-cols-3 gap-3">
        <ReadoutCard label="This week" value={fmtDur(doc?.time.week ?? 0)} />
        <ReadoutCard label="Last 30 days" value={fmtDur(doc?.time.month ?? 0)} />
        <ReadoutCard label="In total" value={fmtDur(doc?.time.total ?? 0)} />
      </section>

      <LogTime categoryId={id} name={cat.name} today={today} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-2 font-semibold">To do and ideas</h2>
          <Checklist
            label={`${cat.name} list`}
            placeholder="Add something…"
            max={100}
            items={doc?.items ?? []}
            onChange={(items) => page.update((p) => p && { ...p, items })}
          />
        </section>
        <DayNotes
          notes={doc?.notes ?? ''}
          placeholder={`Anything worth remembering about ${cat.name}`}
          onSave={(notes) => page.update((p) => p && { ...p, notes })}
        />
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-2 font-semibold">Latest</h2>
        {doc?.recent.length ? (
          <ul className="divide-y divide-line-2 text-sm">
            {doc.recent.map((s) => (
              <li key={s.blockId} className="flex items-center gap-3 py-2">
                <Link
                  to={s.date === today ? '/today' : `/today?date=${s.date}`}
                  className="w-20 shrink-0 text-muted hover:underline"
                >
                  {relDay(s.date, today) ?? shortDate(s.date)}
                </Link>
                <span className="min-w-0 flex-1 truncate">{s.title || 'Untitled block'}</span>
                <span className={cn('shrink-0', STATUS[s.status][1])}>{STATUS[s.status][0]}</span>
                <span className="w-16 shrink-0 text-right font-medium tabular-nums">
                  {s.minutes ? fmtDur(s.minutes) : '–'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            Nothing yet. Time you add above, or on Today in this category, shows up here.
          </p>
        )}
      </section>

      <footer className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button
          variant="secondary"
          onClick={() => cats.patch.mutate({ id, inSidebar: !cat.inSidebar })}
          disabled={cats.patch.isPending}
        >
          {cat.inSidebar ? 'Take out of the menu' : 'Show in the menu'}
        </Button>
        <ConfirmButton
          label="Delete"
          name={cat.name}
          question="Delete it with its list and notes? Your past days stay."
          onConfirm={() => cats.remove.mutate(id, { onSuccess: () => navigate('/today', { replace: true }) })}
        />
      </footer>
    </div>
  );
}

/** Puts a block in this category on today's plan, either still to do or already done. */
function LogTime({ categoryId, name, today }: { categoryId: string; name: string; today: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('30');
  const min = Number(minutes);
  const ok = /^\d+$/.test(minutes) && min >= 1 && min <= 1440;
  const save = useMutation({
    mutationFn: (done: boolean) =>
      planningApi.addBlock(today, {
        id: newId(),
        title: title.trim() || name,
        categoryId,
        plannedMin: min,
        status: done ? 'done' : 'pending',
      }),
    onSuccess: (day, done) => {
      qc.setQueryData(qk.day(today), day);
      qc.invalidateQueries({ queryKey: qk.categoryPage(categoryId) });
      qc.invalidateQueries({ queryKey: qk.streak });
      qc.invalidateQueries({ queryKey: ['range'] });
      setTitle('');
      toast.show(done ? `${fmtDur(min)} of ${name} added` : "Added to today's plan");
    },
    onError: (e) =>
      toast.show(e instanceof HttpError ? e.message : 'Could not add it. Check your connection.', {
        tone: 'error',
      }),
  });
  const input = 'h-10 rounded-lg border border-line bg-surface px-3 text-sm';
  return (
    <form
      aria-label={`Add ${name} time`}
      className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) save.mutate(true);
      }}
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        aria-label="What you did or will do"
        placeholder={`What part of ${name}?`}
        className={`${input} min-w-48 flex-1`}
      />
      <label className="flex items-center gap-2 text-sm text-muted">
        <input
          inputMode="numeric"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          aria-label="Minutes"
          className={`${input} w-20 text-right text-ink`}
        />
        min
      </label>
      <Button type="submit" disabled={!ok || save.isPending}>
        I did this
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={!ok || save.isPending}
        onClick={() => save.mutate(false)}
      >
        Plan it for today
      </Button>
    </form>
  );
}
