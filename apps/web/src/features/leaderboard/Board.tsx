import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { RANK_MIN_DAYS, type LeaderboardRowDto } from '@lockin/shared';
import { communityApi, ck, type BoardArgs } from '../../api/community';
import { Avatar } from '../../components/social/Avatar';
import { More } from '../../components/ui/More';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { Icon } from '../../components/ui/Icon';
import { cn } from '../../lib/cn';
import { Podium } from './Podium';
import { Sparkline } from './Sparkline';

const firstName = (r: LeaderboardRowDto) => r.user.displayName.split(' ')[0]!;
const points = (n: number) => `${n.toFixed(1)} ${n.toFixed(1) === '1.0' ? 'point' : 'points'}`;

function Delta({ value }: { value: number | null }) {
  if (!value) return null;
  const up = value > 0;
  return (
    <span
      title="Change since the last period"
      className={cn('flex items-center gap-0.5 font-bold', up ? 'text-good' : 'text-bad')}
    >
      <Icon name={up ? 'up' : 'down'} className="size-4" strokeWidth={3.4} />
      <span className="sr-only">{up ? 'up' : 'down'}</span>
      {Math.abs(value).toFixed(1)}
    </span>
  );
}

/** One person's line. The same markup is used for your own row when it is pinned to the bottom. */
export function BoardRow({ row, pinned = false }: { row: LeaderboardRowDto; pinned?: boolean }) {
  return (
    <li
      data-me={row.me || undefined}
      aria-current={row.me ? 'true' : undefined}
      className={cn(
        'flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5',
        row.me && 'bg-accent-soft',
        pinned && 'rounded-2xl border-2 border-accent-edge shadow-lg',
      )}
    >
      <span className="w-6 shrink-0 text-center font-extrabold text-muted">{row.rank ?? '–'}</span>
      <Link to={`/u/${row.user.username}`} className="group flex min-w-0 flex-1 items-center gap-3.5">
        <Avatar name={row.user.displayName} url={row.user.avatarUrl} lock={row.user.lock} />
        <span className="min-w-0">
          <span className="block truncate text-[17px] leading-snug font-bold group-hover:underline">
            {row.me ? 'You' : row.user.displayName}
          </span>
          <span className="block truncate text-sm text-muted">
            {row.rank == null
              ? `${row.activeDays} of ${RANK_MIN_DAYS} days to get a place`
              : row.streak
                ? `${row.streak} ${row.streak === 1 ? 'day' : 'days'} in a row`
                : `@${row.user.username}`}
          </span>
        </span>
      </Link>
      <span className="hidden w-14 justify-end text-[15px] sm:flex">
        <Delta value={row.delta} />
      </span>
      {row.spark && (
        <span className="hidden sm:block">
          <Sparkline values={row.spark} label={`${row.user.displayName}'s last 7 days`} />
        </span>
      )}
      <span className="display w-13 shrink-0 text-right text-xl">
        {row.cs == null ? <span className="text-muted">–</span> : row.cs.toFixed(1)}
      </span>
    </li>
  );
}

/** How far the next place is: the one line that makes you want to do one more block. */
function Chase({
  rows,
  me,
  live,
}: {
  rows: readonly LeaderboardRowDto[];
  me: LeaderboardRowDto;
  live: boolean;
}) {
  let head: string | null = null;
  if (me.rank == null) {
    const left = RANK_MIN_DAYS - me.activeDays;
    if (left > 0) head = `${left} more full ${left === 1 ? 'day' : 'days'} and you get a place here.`;
  } else if (me.cs != null) {
    const i = rows.findIndex((r) => r.me);
    const other = i > 0 ? rows[i - 1] : rows[i + 1];
    if (i < 0 || other?.cs == null) return null;
    const gap = Math.abs(other.cs - me.cs);
    const name = firstName(other);
    head =
      gap < 0.05
        ? `You and ${name} are level.`
        : i === 0
          ? `You're first. ${name} is ${points(gap)} behind.`
          : `You're ${points(gap)} behind ${name}.`;
  }
  if (!head) return null;
  return (
    <p className="rounded-2xl border-2 border-accent-edge bg-accent-soft px-4 py-3">
      <b>{head}</b> {live && 'Every block you finish today counts.'}
    </p>
  );
}

/**
 * A full leaderboard: the first three on steps, the rows (50 at a time), and your own row pinned to the
 * bottom of the screen whenever it isn't visible (scrolled away, or on a later page).
 */
export function Board({ args, empty }: { args: BoardArgs; empty?: ReactNode }) {
  const q = useInfiniteQuery({
    queryKey: ck.board(args),
    queryFn: ({ pageParam }) => communityApi.board(args, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 60_000,
  });
  const box = useRef<HTMLDivElement>(null);
  const [meVisible, setMeVisible] = useState(true);
  const first = q.data?.pages[0];
  const rows = q.data?.pages.flatMap((p) => p.rows) ?? [];
  const meLoaded = rows.some((r) => r.me);
  const podium = rows.length > 2 && rows[2]!.rank != null ? 3 : 0;
  const listed = rows.slice(podium);

  useEffect(() => {
    const el = box.current?.querySelector('[data-me]');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setMeVisible(e!.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [q.data]);

  if (q.isLoading) return <div className="h-80 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />;
  if (q.isError || !first) return <p className="card p-5 text-bad">Could not load the leaderboard.</p>;

  const onPodium = rows.slice(0, podium).some((r) => r.me);
  const pinned = first.me && !onPodium && (!meLoaded || !meVisible);
  return (
    <div ref={box} className="space-y-4">
      {first.notListed && (
        <p role="status" className="rounded-2xl border-2 border-accent-edge bg-accent-soft px-4 py-3">
          {first.notListed === 'unverified' ? (
            "You're not on this board yet: confirm your email first (see the note at the top)."
          ) : (
            <>
              You're not on this board, because only people who share with everyone are.{' '}
              <Link to="/settings/privacy" className="textlink">
                Change who sees your progress
              </Link>
            </>
          )}
        </p>
      )}
      {rows.length === 0
        ? (empty ?? <Empty title="Nobody here yet" mood="sleepy" />)
        : podium > 0 && <Podium rows={rows.slice(0, podium)} />}
      {first.me && rows.length > 1 && <Chase rows={rows} me={first.me} live={args.period !== 'all'} />}
      {listed.length > 0 && (
        <ul aria-label="Leaderboard" className="card divide-y-2 divide-line-2 overflow-hidden">
          {listed.map((r) => (
            <BoardRow key={r.user.id} row={r} />
          ))}
        </ul>
      )}
      {rows.length > 0 && rows.every((r) => r.me) && empty}
      {q.hasNextPage && (
        <div className="text-center">
          <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {pinned && first.me && (
        <ul aria-label="Your position" className="sticky bottom-24 z-[5] md:bottom-4">
          <BoardRow row={first.me} pinned />
        </ul>
      )}
      <More label="How points work">
        <p className="max-w-xl text-[15px] text-muted">
          70% is your average day score, 30% is how many days you showed up. A day counts when it has at least
          4 hours planned or 5 items, and you need {RANK_MIN_DAYS} of those to get a place. Weeks start on
          Monday in your own time zone. Updated{' '}
          {new Date(first.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
        </p>
      </More>
    </div>
  );
}
