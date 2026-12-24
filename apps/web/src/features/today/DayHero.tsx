import type { ReactNode } from 'react';
import { freeGaps, type BlockDto, type BlockTiming } from '@lockin/shared';
import { ScoreLock } from '../../components/ui/ScoreLock';
import { cn } from '../../lib/cn';
import { clock } from '../../lib/dates';

const minutes = (n: number) =>
  n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`;

function Stat({ label, value, sub, hot }: { label: string; value: ReactNode; sub: string; hot?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-white/75">{label}</dt>
      <dd>
        <span className={cn('display text-xl', hot && 'text-[#ffb27a]')}>{value}</span>
        <span className="ml-1 text-xs text-white/75">{sub}</span>
      </dd>
    </div>
  );
}

/** What the panel is about: the block running now, the next one, or how the day stands. */
function useMoment(blocks: BlockDto[], timings: BlockTiming[], nowMin: number | null, currentIndex: number) {
  if (nowMin == null) return null;
  const current = blocks[currentIndex];
  if (current && current.status === 'pending')
    return { kind: 'now' as const, block: current, t: timings[currentIndex]! };
  const i = blocks.findIndex((b, j) => b.status === 'pending' && timings[j]!.start >= nowMin);
  return i >= 0 ? { kind: 'next' as const, block: blocks[i]!, t: timings[i]! } : null;
}

/** The top of the Today page: the score lock, the current block with its two buttons, and the day's numbers. */
export function DayHero({
  blocks,
  timings,
  score,
  yesterday,
  streak,
  plannedMin,
  nowMin,
  currentIndex,
  isPast,
  onDone,
  onStart,
}: {
  blocks: BlockDto[];
  timings: BlockTiming[];
  score: number | null;
  yesterday: number | null;
  streak: { current: number; best: number } | undefined;
  plannedMin: number;
  /** Minutes since the plan's midnight, or null when the day shown is not today. */
  nowMin: number | null;
  currentIndex: number;
  isPast: boolean;
  onDone: (id: string) => void;
  onStart: (id: string) => void;
}) {
  const moment = useMoment(blocks, timings, nowMin, currentIndex);
  const done = blocks.filter((b) => b.status === 'done').length;
  const open = blocks.filter((b) => b.status === 'pending').length;
  const saved = timings.reduce((a, t) => a + (t.saved ?? 0), 0);
  const lost = Math.round(timings.reduce((a, t) => a + t.lost, 0));
  const span = moment ? Math.max(1, moment.t.end - moment.t.start) : 1;
  const gone = moment?.kind === 'now' && nowMin != null ? nowMin - moment.t.start : 0;

  return (
    <section
      aria-label="Day summary"
      className="overflow-hidden rounded-3xl bg-brand text-white [--lock-body:var(--brand)]"
    >
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-5 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-10 sm:p-8">
        <ScoreLock score={score ?? 0} className="w-full sm:row-span-2" />
        <div className={cn('min-w-0', moment ? 'sm:self-end' : 'sm:row-span-2')}>
          {moment ? (
            <>
              <p className="text-sm text-white/80">
                {moment.kind === 'now'
                  ? `Now, until ${clock(moment.t.end)}`
                  : `Next, at ${clock(moment.t.start)}`}
              </p>
              <p className="display mt-1 text-xl leading-tight text-balance break-words sm:text-4xl">
                {moment.block.title || 'Untitled block'}
              </p>
              {moment.kind === 'now' && (
                <div className="mt-4 max-w-md">
                  <div className="h-2 overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-flame transition-[width] duration-500"
                      style={{ width: `${Math.min(100, (gone / span) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-sm text-white/80">{minutes(Math.round(span - gone))} left</p>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="display text-xl leading-tight text-balance sm:text-4xl">
                {score === 100
                  ? 'Locked in.'
                  : isPast
                    ? `${done} of ${blocks.length} blocks done`
                    : nowMin == null
                      ? `${minutes(plannedMin)} planned`
                      : open
                        ? `${open} ${open === 1 ? 'block' : 'blocks'} still to mark`
                        : 'That was the plan for today'}
              </p>
              <p className="mt-2 text-sm text-white/80">
                {score === 100
                  ? 'Everything on the plan is done.'
                  : nowMin != null && open
                    ? 'Tick what you finished so your score is right.'
                    : yesterday != null
                      ? `The day before scored ${yesterday}%.`
                      : 'No plan the day before.'}
              </p>
            </>
          )}
        </div>
        {moment && (
          <div className="col-span-2 flex gap-2 sm:col-span-1 sm:col-start-2 sm:-mt-4 sm:self-start">
            <button
              onClick={() => onDone(moment.block.id)}
              className="h-11 flex-1 rounded-xl bg-flame px-6 font-semibold text-flame-ink transition-[filter,scale] hover:brightness-110 active:scale-[0.98] sm:flex-none"
            >
              Mark done
            </button>
            {!moment.block.startedAt && (
              <button
                onClick={() => onStart(moment.block.id)}
                className="h-11 flex-1 rounded-xl border border-white/40 px-6 font-semibold transition-colors hover:bg-white/10 sm:flex-none"
              >
                Start now
              </button>
            )}
          </div>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-3 bg-black/20 px-5 py-4 sm:px-8 lg:grid-cols-6">
        <Stat
          label="Streak"
          value={streak?.current ?? '–'}
          sub={`days, best ${streak?.best ?? 0}`}
          hot={!!streak?.current}
        />
        <Stat label="Blocks done" value={done} sub={`of ${blocks.length}`} />
        <Stat label={saved < 0 ? 'Running over' : 'Time saved'} value={Math.abs(saved)} sub="min" />
        <Stat label="Time lost" value={lost} sub="min" />
        <Stat label="Free gaps" value={freeGaps(timings)} sub="min" />
        <Stat label="Day before" value={yesterday == null ? '–' : `${yesterday}%`} sub="" />
      </dl>
    </section>
  );
}
