import { lazy, Suspense, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { addDays, type BlockDto, type CategoryDto } from '@lockin/shared';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { Sheet } from '../../components/ui/Sheet';
import { Tick } from '../../components/ui/Tick';
import { cn } from '../../lib/cn';
import { clock, longDate } from '../../lib/dates';
import { useWide } from '../../lib/useWide';
import type { PlannedLine } from '../../lib/parsePlan';
import { FormatPicker } from '../formats/FormatPicker';
import { useReusePlan } from '../formats/useReusePlan';
import { ProgressLine } from './ProgressLine';
import { categoryFor, QuickAdd } from './QuickAdd';
import type { Slot } from './moment';
import type { useDayScore } from './useDayScore';

const ArrangeList = lazy(() => import('./ArrangeList'));

type View = ReturnType<typeof useDayScore>;

/** "9:30 AM, 45 min", or what became of it. */
function details(b: BlockDto, slot: Slot): string {
  const planned = b.plannedMin ?? 0;
  const at = slot.timed ? `${clock(slot.start)}, ` : '';
  const overlap = b.status === 'pending' && slot.gap < 0 ? `, ${-slot.gap} min overlap` : '';
  switch (b.status) {
    case 'missed':
      return 'Missed';
    case 'partial':
      return b.actualMin == null ? 'Partly done' : `${at}${b.actualMin} of ${planned} min`;
    case 'done':
      return `${at}${b.actualMin ?? planned} min`;
    default:
      return `${at}${planned} min${overlap}`;
  }
}

/** The day's blocks as a list to tick off. Press a row to change it; type at the bottom to add. */
export function PlanCard({
  date,
  today,
  view,
  categories,
  current,
  running,
  onOpen,
  className,
}: {
  date: string;
  today: string;
  view: View;
  categories: readonly CategoryDto[];
  /** The block the big lock offers, and what to call it. */
  current: { id: string; label: string } | null;
  /** The block the timer is running for. */
  running?: string;
  onOpen: (id: string) => void;
  className?: string;
}) {
  const { blocks, slots, day } = view;
  const [menu, setMenu] = useState(false);
  const wide = useWide();
  const [showEarlier, setShowEarlier] = useState(false);
  const color = new Map(categories.map((c) => [c.id, c.color]));
  const done = blocks.filter((b) => b.status === 'done').length;
  const when = date === today ? 'today' : date < today ? 'past' : 'future';
  // On a phone, the part of today that is behind you folds away, so what is next stays near the top.
  const open = blocks.findIndex((b) => b.status === 'pending');
  const folded = !wide && when === 'today' && !showEarlier && open >= 3 ? open - 1 : 0;

  return (
    <section aria-label="Plan" className={cn('card overflow-hidden', className)}>
      <div className="px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
        <div className="mb-4 flex items-center gap-2">
          <h2 className="display min-w-0 flex-1 truncate text-xl lg:text-2xl">
            {when === 'today' ? "Today's plan" : 'The plan'}
          </h2>
          <span className="font-bold whitespace-nowrap">
            {done} of {blocks.length} done
          </span>
          <button
            type="button"
            aria-label="Change the plan"
            aria-haspopup="dialog"
            onClick={() => setMenu(true)}
            className="-mr-2 grid size-9 place-items-center rounded-full text-muted hover:bg-line-2 hover:text-ink"
          >
            <Icon name="dots" strokeWidth={3.4} />
          </button>
        </div>
        <ProgressLine score={view.score} line={view.line} totals={view.totals} open={view.open} when={when} />
      </div>

      {folded > 0 && (
        <button
          type="button"
          onClick={() => setShowEarlier(true)}
          className="flex h-12 w-full items-center gap-2 px-4 text-[15px] font-bold text-muted hover:bg-line-2/50"
        >
          <Icon name="down" className="size-4.5" strokeWidth={3} />
          Show {folded} earlier
        </button>
      )}
      <ol aria-label="Blocks">
        {blocks.map((b, i) => {
          if (i < folded) return null;
          const name = b.title || 'Untitled block';
          const chip = b.id === running ? 'Locked in' : b.id === current?.id ? current.label : null;
          return (
            <li key={b.id} className={cn('flex items-center pr-2 sm:pr-3', chip && 'bg-accent-soft')}>
              <button
                type="button"
                aria-label={`Open ${name}`}
                aria-current={chip ? 'time' : undefined}
                onClick={() => onOpen(b.id)}
                className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left hover:bg-line-2/50 sm:pl-4"
              >
                <span
                  aria-hidden="true"
                  className="h-10 w-1.75 shrink-0 rounded-full"
                  style={{ background: (b.categoryId && color.get(b.categoryId)) || 'var(--line)' }}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block truncate text-[17px] leading-snug font-bold',
                      b.status !== 'pending' && 'text-muted',
                      b.status === 'missed' && 'line-through',
                    )}
                  >
                    {name}
                  </span>
                  <span className="block truncate text-sm text-muted">{details(b, slots[i]!)}</span>
                </span>
                {chip && (
                  <span className="shrink-0 rounded-lg bg-accent px-2.5 py-0.5 text-sm font-extrabold text-on-accent">
                    {chip}
                  </span>
                )}
              </button>
              <Tick status={b.status} name={name} onChange={(status) => day.patch(b.id, { status })} />
            </li>
          );
        })}
      </ol>

      <QuickAdd
        onAdd={(lines) => addLines(day, lines, categories)}
        className="px-3 pt-2 pb-4 sm:px-4 sm:pb-5"
      />
      {menu && <PlanMenu date={date} view={view} onClose={() => setMenu(false)} />}
    </section>
  );
}

/** Puts typed lines at the end of the plan, each in the section its name starts with. */
export function addLines(day: View['day'], lines: PlannedLine[], categories: readonly CategoryDto[]) {
  for (const l of lines) day.add(undefined, { ...l, categoryId: categoryFor(l.title, categories) });
}

type Step = 'menu' | 'arrange' | 'format' | 'copy' | 'save';
const STEPS: Array<[Exclude<Step, 'menu'>, string]> = [
  ['arrange', 'Change the order'],
  ['format', 'Use a day format'],
  ['copy', 'Copy another day'],
  ['save', 'Save this as a day format'],
];

function PlanMenu({ date, view, onClose }: { date: string; view: View; onClose: () => void }) {
  const [step, setStep] = useState<Step>('menu');
  const title = STEPS.find(([s]) => s === step)?.[1] ?? 'Change the plan';
  return (
    <Sheet title={title} onClose={onClose}>
      {step === 'menu' ? (
        <ul className="space-y-2">
          {STEPS.map(([s, label]) => (
            <li key={s}>
              <Button
                variant="secondary"
                full
                className="h-13! justify-between! text-base!"
                onClick={() => setStep(s)}
              >
                {label}
                <Icon name="next" className="text-muted" />
              </Button>
            </li>
          ))}
        </ul>
      ) : step === 'arrange' ? (
        <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-line-2" />}>
          <ArrangeList blocks={view.blocks} onReorder={view.day.reorder} />
        </Suspense>
      ) : step === 'format' ? (
        <FormatPicker date={date} onDone={onClose} />
      ) : step === 'copy' ? (
        <CopyDay date={date} onDone={onClose} />
      ) : (
        <SaveFormat date={date} onDone={onClose} />
      )}
    </Sheet>
  );
}

function CopyDay({ date, onDone }: { date: string; onDone: () => void }) {
  const [from, setFrom] = useState(addDays(date, -1));
  const reuse = useReusePlan(date, onDone);
  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">
        The other day's blocks replace the ones on this day, ready to do. You can undo it.
      </p>
      <input
        type="date"
        value={from}
        onChange={(e) => setFrom(e.target.value)}
        aria-label="Day to copy"
        className="field w-full"
      />
      <Button full disabled={!from || reuse.busy} onClick={() => reuse.copyDay(from)}>
        {from ? `Copy ${longDate(from)}` : 'Pick a day'}
      </Button>
    </div>
  );
}

function SaveFormat({ date, onDone }: { date: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const qc = useQueryClient();
  const toast = useToast();
  const save = async () => {
    try {
      await planningApi.templateFromDay(date, name.trim());
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.show(`Saved "${name.trim()}" as a day format`);
      onDone();
    } catch (e) {
      toast.show(e instanceof HttpError ? e.message : 'Could not save the day format', { tone: 'error' });
    }
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) void save();
      }}
    >
      <p className="text-[15px] text-muted">
        Give this kind of day a name. Then any other day can start as a copy of it with one tap.
      </p>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Class day, exam day, Sunday…"
        aria-label="Day format name"
        maxLength={60}
        className="field w-full"
      />
      <Button type="submit" full disabled={!name.trim()}>
        Save
      </Button>
    </form>
  );
}
