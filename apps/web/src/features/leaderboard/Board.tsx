import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { LeaderboardRowDto } from '@lockin/shared';
import { RANK_MIN_DAYS } from '@lockin/shared';
import { communityApi, ck, type BoardArgs } from '../../api/community';
import { Avatar } from '../../components/social/Avatar';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { Sparkline } from './Sparkline';

const MEDALS = ['🥇', '🥈', '🥉'];

function Delta({ value }: { value: number | null }) {
  if (value == null || value === 0) return <span className="text-muted">–</span>;
  const up = value > 0;
  return (
    <span className={cn('font-medium tabular-nums', up ? 'text-good' : 'text-bad')}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span>
      <span className="sr-only">{up ? 'up' : 'down'}</span> {Math.abs(value).toFixed(1)}
    </span>
  );
}

/** One person's line. The same markup is used for the pinned "you" row at the bottom. */
export function BoardRow({ row, pinned = false }: { row: LeaderboardRowDto; pinned?: boolean }) {
  const rank = row.rank;
  return (
    <li
      data-me={row.me || undefined}
      aria-current={row.me ? 'true' : undefined}
      className={cn(
        'grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 px-3 py-2.5 sm:grid-cols-[2.5rem_1fr_4.5rem_3.5rem_4rem_4.5rem]',
        row.me && 'bg-gold/10',
        pinned && 'rounded-xl border border-gold/50 bg-surface shadow-sm',
      )}
    >
      <span className="text-center text-sm font-semibold tabular-nums">
        {rank == null ? (
          <span className="text-muted">–</span>
        ) : rank <= 3 ? (
          <span role="img" aria-label={`Rank ${rank}`} className="text-lg">
            {MEDALS[rank - 1]}
          </span>
        ) : (
          rank
        )}
      </span>
      <Link to={`/u/${row.user.username}`} className="flex min-w-0 items-center gap-2.5 hover:underline">
        <Avatar name={row.user.displayName} url={row.user.avatarUrl} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {row.user.displayName}
            {row.me && <span className="font-normal text-muted"> (you)</span>}
          </span>
          <span className="block truncate text-xs text-muted">
            {rank == null
              ? `Not ranked yet · ${row.activeDays} of ${RANK_MIN_DAYS} days`
              : `@${row.user.username}`}
            <span className="sm:hidden">{row.streak !== undefined && ` · 🔥 ${row.streak}`}</span>
          </span>
        </span>
      </Link>
      <span className="text-right text-base font-semibold tabular-nums">
        {row.cs == null ? <span className="text-muted">–</span> : row.cs.toFixed(1)}
      </span>
      <span className="hidden text-right text-sm tabular-nums sm:block">
        {row.streak === undefined ? <span className="text-muted">–</span> : `🔥 ${row.streak}`}
      </span>
      <span className="hidden text-right text-sm sm:block">
        <Delta value={row.delta} />
      </span>
      <span className="hidden justify-end sm:flex">
        {row.spark ? (
          <Sparkline values={row.spark} label={`${row.user.displayName}'s last 7 days`} />
        ) : (
          <span className="text-xs text-muted">hidden</span>
        )}
      </span>
    </li>
  );
}

/**
 * A full leaderboard: header, rows (50 at a time), and your own row pinned to the bottom of the
 * screen whenever it isn't visible (scrolled away, or on a later page).
 */
export function Board({ args, empty }: { args: BoardArgs; empty?: React.ReactNode }) {
  const q = useInfiniteQuery({
    queryKey: ck.board(args),
    queryFn: ({ pageParam }) => communityApi.board(args, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 60_000,
  });
  const listRef = useRef<HTMLUListElement>(null);
  const [meVisible, setMeVisible] = useState(true);
  const first = q.data?.pages[0];
  const rows = q.data?.pages.flatMap((p) => p.rows) ?? [];
  const meLoaded = rows.some((r) => r.me);

  useEffect(() => {
    const el = listRef.current?.querySelector('[data-me]');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setMeVisible(e!.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [q.data]);

  if (q.isLoading) return <div className="h-64 animate-pulse rounded-xl bg-line-2" aria-busy="true" />;
  if (q.isError || !first)
    return (
      <p className="rounded-xl border border-line p-6 text-sm text-bad">Could not load the leaderboard.</p>
    );

  const showPinned = first.me && (!meLoaded || !meVisible);
  return (
    <div className="space-y-3">
      {first.notListed && (
        <p role="status" className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
          {first.notListed === 'unverified' ? (
            "You're not on this board yet: confirm your email first (see the banner at the top)."
          ) : (
            <>
              You're not on this board, because only people who share with everyone are.{' '}
              <Link to="/settings/privacy" className="font-medium underline underline-offset-4">
                Change who sees your progress
              </Link>
            </>
          )}
        </p>
      )}
      {rows.length === 0 ? (
        (empty ?? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
            Nobody here yet.
          </p>
        ))
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div
            aria-hidden="true"
            className="grid grid-cols-[2.5rem_1fr_auto] gap-3 border-b border-line-2 px-3 py-2 text-[11px] font-semibold tracking-wide text-muted uppercase sm:grid-cols-[2.5rem_1fr_4.5rem_3.5rem_4rem_4.5rem]"
          >
            <span className="text-center">#</span>
            <span>Person</span>
            <span className="text-right" title="Consistency Score">
              Score
            </span>
            <span className="hidden text-right sm:block">Streak</span>
            <span className="hidden text-right sm:block" title="Change since the last period">
              Change
            </span>
            <span className="hidden text-right sm:block">7 days</span>
          </div>
          <ul ref={listRef} aria-label="Leaderboard" className="divide-y divide-line-2">
            {rows.map((r) => (
              <BoardRow key={r.user.id} row={r} />
            ))}
          </ul>
        </div>
      )}
      {rows.length > 0 && rows.every((r) => r.me) && empty}
      {q.hasNextPage && (
        <div className="text-center">
          <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {showPinned && first.me && (
        <ul aria-label="Your position" className="sticky bottom-18 z-[5] md:bottom-4">
          <BoardRow row={first.me} pinned />
        </ul>
      )}
      <p className="text-xs text-muted">
        Score = 70% your average day score + 30% how many days you showed up. A day counts when it has at
        least 4 hours planned or 5 items. You need {RANK_MIN_DAYS} counted days to get a rank. Updated{' '}
        {new Date(first.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
      </p>
    </div>
  );
}
