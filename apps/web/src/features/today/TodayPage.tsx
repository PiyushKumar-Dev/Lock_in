import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addDays,
  dayTotals,
  freeGaps,
  nowIn,
  schedule,
  taskScoreDate,
  ymd,
  type CategoryDto,
} from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { clock, longDate, relDay } from '../../lib/dates';
import { useNow } from '../../lib/useNow';
import { BlockTable } from './BlockTable';
import { ReadoutCard } from './Readout';
import { Timeline } from './Timeline';
import { useDay } from './useDay';
import { confetti } from '../../components/celebrate/confetti';
import { DayNotes } from './DayNotes';
import { DailyNumbers } from './DailyNumbers';
import { trackingApi, tk } from '../../api/tracking';
import { TodayTasks } from '../tasks/TodayTasks';

export function TodayPage() {
  const { user } = useAuth();
  const tz = user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dayStart = user?.settings.dayStart;
  const now = useNow();
  const clockNow = nowIn(tz, now);
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = raw && ymd.safeParse(raw).success ? raw : clockNow.date;
  const isToday = date === clockNow.date;
  const setDate = (d: string) => setParams(d === clockNow.date ? {} : { date: d }, { replace: true });

  const day = useDay(date);
  const yesterday = useQuery({
    queryKey: qk.day(addDays(date, -1)),
    queryFn: () => planningApi.day(addDays(date, -1)),
  });
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const categories = useQuery({ queryKey: qk.categories, queryFn: planningApi.categories });
  const catMap = useMemo(
    () => new Map<string, CategoryDto>((categories.data ?? []).map((c) => [c.id, c])),
    [categories.data],
  );

  const tasks = useQuery({
    queryKey: tk.tasks({ for: date }),
    queryFn: () => trackingApi.tasks({ for: date, status: 'all' }),
  });
  const taskItems = tasks.data?.items;
  // Plain derivations (cheap): the React Compiler lint can't preserve a memo keyed on `date` here.
  const scoringTasks = (taskItems ?? []).filter((t) => taskScoreDate(t) === date);

  const blocks = day.day.blocks;
  const timings = useMemo(() => schedule(blocks, dayStart), [blocks, dayStart]);
  // Instant client-side score with the same shared rules the server uses; the server's copy is what counts.
  const totals = dayTotals(blocks, scoringTasks, dayStart, timings);
  const score = blocks.length || tasks.data ? totals.score : day.day.score.score;
  useHundredCelebration(date, score);

  let nowMin: number | null = isToday ? clockNow.minutes : null;
  if (nowMin != null && timings.length && nowMin < Math.min(...timings.map((t) => t.start))) nowMin += 1440; // past midnight
  const currentIndex = nowMin == null ? -1 : timings.findIndex((t) => nowMin! >= t.start && nowMin! < t.end);

  const savedSum = timings.reduce((a, t) => a + (t.saved ?? 0), 0);
  const lostSum = Math.round(timings.reduce((a, t) => a + t.lost, 0));
  const lateN = timings.filter((t) => t.late > 0).length;
  const missedN = blocks.filter((b) => b.status === 'missed').length;
  const partialN = blocks.filter((b) => b.status === 'partial').length;
  const doneN = blocks.filter((b) => b.status === 'done').length;
  const overlap = timings.reduce((a, t) => a + Math.max(0, -t.gap), 0);
  const ys = yesterday.data?.score.score ?? null;
  const diff = (score ?? 0) - (ys ?? 0);

  const focusBlock = (id: string) =>
    document.querySelector<HTMLInputElement>(`#block-${id} input[aria-label="Block title"]`)?.focus();
  const addAndFocus = (index?: number) => {
    const id = day.add(index);
    setTimeout(() => focusBlock(id), 50);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{relDay(date, clockNow.date) ?? 'Plan'}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{longDate(date)}</h1>
        </div>
        <nav className="flex items-center gap-2" aria-label="Choose day">
          <Button variant="secondary" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
            ←
          </Button>
          <Button variant="secondary" onClick={() => setDate(clockNow.date)} disabled={isToday}>
            Today
          </Button>
          <Button variant="secondary" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">
            →
          </Button>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label="Go to date"
            className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
          />
        </nav>
      </header>

      {day.isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-line-2" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-line-2" />
        </div>
      ) : blocks.length === 0 ? (
        <EmptyDay date={date} onAdd={() => addAndFocus()} replaceWith={day.replaceWith} />
      ) : (
        <>
          <section aria-label="Day summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            <ReadoutCard
              label="Progress"
              value={`${score ?? 0}%`}
              sub={ys == null ? 'no plan yesterday' : `yesterday ${ys}%`}
              tone={ys != null && diff > 0 ? 'good' : undefined}
            />
            <ReadoutCard
              label="Streak"
              value={streak.data?.current ?? '–'}
              sub={`days · best ${streak.data?.best ?? 0}`}
            />
            <ReadoutCard
              label="Blocks done"
              value={`${doneN}`}
              sub={`of ${blocks.length}${partialN ? `, ${partialN} partly` : ''}`}
            />
            <ReadoutCard
              label={savedSum < 0 ? 'Running over' : 'Time saved'}
              value={`${Math.abs(savedSum)}`}
              sub="min"
              tone={savedSum > 0 ? 'good' : savedSum < 0 ? 'bad' : undefined}
            />
            <ReadoutCard
              label="Time lost"
              value={`${lostSum}`}
              sub={`min${missedN ? `, ${missedN} missed` : ''}${lateN ? `, ${lateN} late` : ''}`}
              tone={lostSum ? 'bad' : undefined}
            />
            <ReadoutCard
              label={overlap ? 'Free / overlap' : 'Free gaps'}
              value={`${freeGaps(timings)}`}
              sub={overlap ? `min free, ${overlap} min overlap` : 'min'}
            />
            {isToday ? (
              <ReadoutCard
                label="Now"
                tone="now"
                value={currentIndex >= 0 ? blocks[currentIndex]!.title || 'Untitled block' : '—'}
                sub={currentIndex >= 0 ? `until ${clock(timings[currentIndex]!.end)}` : 'No block right now'}
              />
            ) : (
              <ReadoutCard
                label="Planned"
                value={`${Math.round((totals.plannedMin / 60) * 10) / 10}`}
                sub="hours"
              />
            )}
          </section>

          <section aria-label="Timeline of the day" className="rounded-xl border border-line bg-surface p-3">
            <Timeline
              blocks={blocks}
              timings={timings}
              categories={catMap}
              nowMin={nowMin}
              onSelect={focusBlock}
            />
          </section>

          <Toolbar date={date} onAdd={() => addAndFocus()} replaceWith={day.replaceWith} />

          <BlockTable
            blocks={blocks}
            timings={timings}
            currentIndex={currentIndex}
            categories={categories.data ?? []}
            onReorder={day.reorder}
            actions={{
              patch: day.patch,
              start: (id) => day.start(id, nowIn(tz).time),
              insertBelow: (i) => addAndFocus(i + 1),
              remove: day.remove,
            }}
          />
          <p className="text-sm text-muted">
            Set <b>Status</b> when a block ends. <b>Done</b>: minutes under plan count as saved. <b>Partly</b>
            : the shortfall counts as lost. <b>Missed</b> counts against today. Press <b>Start</b> when you
            begin; late minutes count as lost even if you finish. Typing real minutes in <b>Actual</b> moves
            every later block; <b>Fixed start</b> pins a block to a clock time.
            {!categories.data?.length && (
              <>
                {' '}
                <Link to="/settings/categories" className="font-medium text-board-3 underline dark:text-gold">
                  Add categories
                </Link>{' '}
                to colour your blocks.
              </>
            )}
          </p>
        </>
      )}

      <TodayTasks date={date} today={clockNow.date} tasks={taskItems ?? []} loading={tasks.isLoading} />

      <DailyNumbers date={date} proteinTarget={user?.settings.proteinTarget ?? null} />

      <DayNotes key={date} notes={day.day.notes} onSave={day.setNotes} />
    </div>
  );
}

type ReplaceWith = ReturnType<typeof useDay>['replaceWith'];

function TemplatePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const templates = useQuery({ queryKey: qk.templates, queryFn: planningApi.templates });
  const starters = useQuery({ queryKey: qk.starters, queryFn: planningApi.starters, staleTime: Infinity });
  return (
    <select
      aria-label="Template"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
    >
      <option value="">Choose a template…</option>
      {!!templates.data?.length && (
        <optgroup label="My templates">
          {templates.data.map((t) => (
            <option key={t.id} value={`t:${t.id}`}>
              {t.name}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Starter templates">
        {(starters.data ?? []).map((s) => (
          <option key={s.key} value={`s:${s.key}`}>
            {s.name}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

const srcOf = (v: string) => (v.startsWith('t:') ? { templateId: v.slice(2) } : { starter: v.slice(2) });

function Toolbar({
  date,
  onAdd,
  replaceWith,
}: {
  date: string;
  onAdd: () => void;
  replaceWith: ReplaceWith;
}) {
  const [tpl, setTpl] = useState('');
  const [from, setFrom] = useState(addDays(date, -1));
  const [saving, setSaving] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const saveTemplate = async () => {
    if (!saving?.trim()) return;
    try {
      await planningApi.templateFromDay(date, saving.trim());
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.show(`Saved "${saving.trim()}" as a template`);
      setSaving(null);
    } catch (e) {
      toast.show(e instanceof HttpError ? e.message : 'Could not save the template', { tone: 'error' });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={onAdd}>Add block</Button>
      <span className="flex items-center gap-1">
        <TemplatePicker value={tpl} onChange={setTpl} />
        <Button
          variant="secondary"
          disabled={!tpl}
          onClick={() =>
            replaceWith(() => planningApi.applyTemplate(date, srcOf(tpl), 'replace'), 'apply the template')
          }
        >
          Use
        </Button>
        <Button
          variant="secondary"
          disabled={!tpl}
          onClick={() =>
            replaceWith(() => planningApi.applyTemplate(date, srcOf(tpl), 'append'), 'apply the template')
          }
        >
          Add to end
        </Button>
      </span>
      <span className="flex items-center gap-1">
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          aria-label="Day to copy from"
          className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
        />
        <Button
          variant="secondary"
          onClick={() => replaceWith(() => planningApi.copyFrom(date, from, 'replace'), 'copy that day')}
        >
          Copy that day
        </Button>
      </span>
      {saving === null ? (
        <Button variant="ghost" onClick={() => setSaving('')}>
          Save as template
        </Button>
      ) : (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void saveTemplate();
          }}
        >
          <input
            autoFocus
            value={saving}
            onChange={(e) => setSaving(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSaving(null)}
            placeholder="Template name"
            aria-label="Template name"
            maxLength={60}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
          />
          <Button type="submit" variant="secondary" disabled={!saving.trim()}>
            Save
          </Button>
          <Button type="button" variant="ghost" onClick={() => setSaving(null)}>
            Cancel
          </Button>
        </form>
      )}
    </div>
  );
}

function EmptyDay({
  date,
  onAdd,
  replaceWith,
}: {
  date: string;
  onAdd: () => void;
  replaceWith: ReplaceWith;
}) {
  const templates = useQuery({ queryKey: qk.templates, queryFn: planningApi.templates });
  const starters = useQuery({ queryKey: qk.starters, queryFn: planningApi.starters, staleTime: Infinity });
  const yesterday = addDays(date, -1);
  return (
    <section className="rounded-xl border border-line bg-surface p-6 sm:p-8">
      <h2 className="text-lg font-semibold">No plan for this day yet</h2>
      <p className="mt-1 text-sm text-muted">
        Add blocks one at a time, reuse one of your templates, copy yesterday, or start from an example.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onAdd}>Add first block</Button>
        <Button
          variant="secondary"
          onClick={() => replaceWith(() => planningApi.copyFrom(date, yesterday), 'copy yesterday')}
        >
          Copy yesterday's plan
        </Button>
      </div>
      {!!templates.data?.length && (
        <>
          <h3 className="mt-6 text-sm font-semibold">My templates</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {templates.data.map((t) => (
              <Button
                key={t.id}
                variant="secondary"
                onClick={() =>
                  replaceWith(
                    () => planningApi.applyTemplate(date, { templateId: t.id }),
                    'apply the template',
                  )
                }
              >
                {t.name}
              </Button>
            ))}
          </div>
        </>
      )}
      <h3 className="mt-6 text-sm font-semibold">Start from an example</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(starters.data ?? []).map((s) => (
          <button
            key={s.key}
            onClick={() =>
              replaceWith(() => planningApi.applyTemplate(date, { starter: s.key }), 'apply the template')
            }
            className={cn(
              'rounded-xl border border-line p-4 text-left transition-colors hover:border-board-3 hover:bg-line-2 dark:hover:border-gold',
            )}
          >
            <p className="font-medium">{s.name}</p>
            <p className="mt-1 text-sm text-muted">{s.description}</p>
            <p className="mt-2 text-xs text-muted">{s.blocks.length} blocks</p>
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * Confetti the moment today's score reaches 100% (not when you open a day that's already at 100%, and
 * not again until it drops below and comes back). Skipped for reduced-motion users inside confetti().
 */
function useHundredCelebration(date: string, score: number | null) {
  const last = useRef<{ date: string; score: number | null } | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = { date, score };
    if (prev && prev.date === date && prev.score !== null && prev.score < 100 && score === 100) confetti();
  }, [date, score]);
}
