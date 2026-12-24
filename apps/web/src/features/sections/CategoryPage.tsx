import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fmtDur, type BlockStatus, type CategoryPageDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { newId, planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Checklist } from '../../components/ui/Checklist';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { EditableText } from '../../components/ui/Editable';
import { More } from '../../components/ui/More';
import { cn } from '../../lib/cn';
import { relDay, shortDate, todayFor } from '../../lib/dates';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { Empty } from '../../components/ui/Empty';
import { Facts } from '../../components/ui/Facts';
import { DayNotes } from '../today/DayNotes';
import { IconPicker } from './IconPicker';
import { useCategories } from './useCategories';

/** How many of the latest blocks show before "Earlier". */
const SHOWN = 6;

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
      <Empty title="This category is gone" mood="sleepy">
        <p>It may have been deleted.</p>
        <Link to="/today" className="textlink text-ink">
          Back to Today
        </Link>
      </Empty>
    );

  const doc = page.doc;
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title={
          <span className="flex items-center gap-2 py-1 pl-1">
            <IconPicker
              icon={cat.icon ?? ''}
              color={cat.color}
              label={`Change the icon of ${cat.name}`}
              onPick={(icon) => cats.patch.mutate({ id, icon })}
            />
            <EditableText
              label="Category name"
              value={cat.name}
              maxLength={30}
              onCommit={(v) => v.trim() && cats.patch.mutate({ id, name: v.trim() })}
              className="h-12! max-w-md flex-1 px-1.5! text-[1.75rem]! font-extrabold lg:text-4xl!"
            />
          </span>
        }
        className="mb-5!"
      />

      <Facts
        label="Time spent"
        items={[
          { label: 'This week', value: fmtDur(doc?.time.week ?? 0) },
          { label: 'Last 30 days', value: fmtDur(doc?.time.month ?? 0) },
          { label: 'In total', value: fmtDur(doc?.time.total ?? 0) },
        ]}
      />

      <LogTime categoryId={id} name={cat.name} today={today} />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <h2 className="mb-2 display text-xl">To do and ideas</h2>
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

      <section className="card p-5 sm:p-6">
        <h2 className="mb-2 display text-xl">Latest</h2>
        {doc?.recent.length ? (
          <>
            <Sessions list={doc.recent.slice(0, SHOWN)} today={today} />
            {doc.recent.length > SHOWN && (
              <More label="Earlier" className="mt-1 px-0!">
                <Sessions list={doc.recent.slice(SHOWN)} today={today} />
              </More>
            )}
          </>
        ) : (
          <p className="text-muted">
            Nothing yet. Time you add above, or on Today in this category, shows up here.
          </p>
        )}
      </section>

      <footer className="flex flex-wrap items-center gap-3 px-1">
        <label className="flex items-center gap-2 font-bold">
          Colour
          <input
            type="color"
            value={cat.color}
            onChange={(e) => cats.patch.mutate({ id, color: e.target.value })}
            className="h-10 w-12 cursor-pointer rounded-xl border-2 border-line bg-surface p-1"
          />
        </label>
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

function Sessions({ list, today }: { list: CategoryPageDto['recent']; today: string }) {
  return (
    <ul className="divide-y-2 divide-line-2">
      {list.map((s) => (
        <li key={s.blockId} className="flex items-center gap-3 py-2.5">
          <Link
            to={s.date === today ? '/today' : `/today?date=${s.date}`}
            className="w-22 shrink-0 text-muted hover:underline"
          >
            {relDay(s.date, today) ?? shortDate(s.date)}
          </Link>
          <span className="min-w-0 flex-1 truncate font-bold">{s.title || 'Untitled block'}</span>
          <span className={cn('hidden shrink-0 text-[15px] sm:inline', STATUS[s.status][1])}>
            {STATUS[s.status][0]}
          </span>
          <span className="w-16 shrink-0 text-right font-medium tabular-nums">
            {s.minutes ? fmtDur(s.minutes) : '–'}
          </span>
        </li>
      ))}
    </ul>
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
  return (
    <form
      aria-label={`Add ${name} time`}
      className="card flex flex-wrap items-center gap-2 p-5"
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
        className="field min-w-48 flex-1"
      />
      <label className="flex items-center gap-2 text-muted">
        <input
          inputMode="numeric"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          aria-label="Minutes"
          className="field w-20 text-right text-ink"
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
