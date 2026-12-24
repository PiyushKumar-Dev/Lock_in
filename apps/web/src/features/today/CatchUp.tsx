import { useState } from 'react';
import { addDays, schedule, type BlockDto, type BlockStatus } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { hours } from '../../lib/hours';
import { Icon, type IconName } from '../../components/ui/Icon';
import { cn } from '../../lib/cn';
import { clock } from '../../lib/dates';
import { slotsOf, unanswered } from './moment';
import { useDay } from './useDay';
import type { useDayScore } from './useDayScore';

const ANSWERS: Array<[Exclude<BlockStatus, 'pending'>, string, IconName, string]> = [
  ['done', 'Yes', 'check', 'text-good'],
  ['partial', 'Partly', 'dash', 'text-warn'],
  ['missed', 'No', 'cross', 'text-bad'],
];

/**
 * "Did you do it?" for blocks nobody answered: yesterday's open ones, and today's whose clock time is over.
 * One question at a time, one tap each, so a day away from the app costs seconds to put right.
 */
export function CatchUp({
  date,
  nowMin,
  today,
  className,
}: {
  date: string;
  nowMin: number;
  today: Pick<ReturnType<typeof useDayScore>, 'day' | 'blocks' | 'slots'>;
  className?: string;
}) {
  const { user } = useAuth();
  const before = useDay(addDays(date, -1));
  const [later, setLater] = useState(false);
  const old = before.day.blocks;
  const list: Array<{ block: BlockDto; when: string; day: typeof before }> = [
    ...unanswered(old, slotsOf(old, schedule(old, user?.settings.dayStart), null), null).map((block) => ({
      block,
      when: 'Yesterday',
      day: before,
    })),
    ...unanswered(today.blocks, today.slots, nowMin).map((block) => ({
      block,
      when: `Today at ${clock(today.slots[today.blocks.indexOf(block)]!.start)}`,
      day: today.day,
    })),
  ];
  const first = list[0];
  if (!first || later) return null;
  const { block, when, day } = first;
  const title = block.title || 'Untitled block';

  return (
    <section aria-label="Catch up" className={cn('card p-4 sm:p-5', className)}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug font-extrabold break-words">Did you do {title}?</h2>
          <p className="text-sm text-muted">
            {when}
            {block.plannedMin ? `, ${hours(block.plannedMin)}` : ''}
            {list.length > 1 && `. ${list.length - 1} more after this one.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLater(true)}
          aria-label="Ask me later"
          title="Ask me later"
          className="-mt-1 -mr-1 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-line-2 hover:text-ink"
        >
          <Icon name="cross" className="size-4.5" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {ANSWERS.map(([status, label, icon, tone]) => (
          <button
            key={status}
            type="button"
            onClick={() => day.patch(block.id, { status })}
            className="push flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-line bg-surface font-bold hover:bg-line-2"
          >
            <Icon name={icon} className={cn('size-4.5', tone)} strokeWidth={3.2} />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
