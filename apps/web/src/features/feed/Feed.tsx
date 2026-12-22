import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { REACTIONS, type FeedEventDto, type Paginated, type ReactionEmoji } from '@lockin/shared';
import { communityApi, ck, type FeedArgs } from '../../api/community';
import { Avatar } from '../../components/social/Avatar';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/feedback/Toast';
import { longDate, timeAgo } from '../../lib/dates';
import { cn } from '../../lib/cn';

const REACTION_NAME: Record<ReactionEmoji, string> = { '👏': 'Clap', '🔥': 'Fire', '💪': 'Strong' };

/** What happened, in words. Payload shapes are listed on FeedEventDto. */
export function describeEvent(e: FeedEventDto): { icon: string; text: React.ReactNode } {
  const p = e.payload;
  switch (e.type) {
    case 'perfect_day':
      return { icon: '💯', text: <>had a 100% day on {longDate(String(p.date))}</> };
    case 'streak':
      return { icon: '🔥', text: <>reached a {p.days}-day streak</> };
    case 'best_week':
      return { icon: '🏆', text: <>set a new best week: {p.score}%</> };
    case 'group_join':
      return {
        icon: '👋',
        text: (
          <>
            joined{' '}
            <Link to={`/groups/${String(p.groupId)}`} className="font-medium hover:underline">
              {p.groupName}
            </Link>
          </>
        ),
      };
    case 'goal_achieved':
      return {
        icon: '🎯',
        text: (
          <>
            achieved their main goal: <b className="font-medium">{p.title}</b>
            {p.company && <> · {p.company}</>}
          </>
        ),
      };
  }
}

type FeedData = InfiniteData<Paginated<FeedEventDto>>;

/** Swap my reaction on one event inside the cached pages (so the tap feels instant). */
function applyReaction(data: FeedData | undefined, id: string, emoji: ReactionEmoji | null) {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((pg) => ({
      ...pg,
      items: pg.items.map((e) => {
        if (e.id !== id) return e;
        const reactions = { ...e.reactions };
        if (e.myReaction) reactions[e.myReaction] = Math.max(0, reactions[e.myReaction] - 1);
        if (emoji) reactions[emoji] = (reactions[emoji] ?? 0) + 1;
        return { ...e, reactions, myReaction: emoji };
      }),
    })),
  };
}

function Reactions({ event, args }: { event: FeedEventDto; args: FeedArgs }) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = ck.feed(args);
  const m = useMutation({
    mutationFn: (emoji: ReactionEmoji | null) =>
      emoji ? communityApi.react(event.id, emoji) : communityApi.unreact(event.id),
    onMutate: async (emoji) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<FeedData>(key);
      qc.setQueryData<FeedData>(key, (d) => applyReaction(d, event.id, emoji));
      return { before };
    },
    onError: (_e, _v, ctx) => {
      qc.setQueryData(key, ctx?.before);
      toast.show('Could not save your reaction', { tone: 'error' });
    },
  });
  return (
    <div className="flex gap-1.5" role="group" aria-label="Reactions">
      {REACTIONS.map((r) => {
        const mine = event.myReaction === r;
        const n = event.reactions[r] ?? 0;
        return (
          <button
            key={r}
            aria-pressed={mine}
            aria-label={`${REACTION_NAME[r]}${n ? `, ${n}` : ''}`}
            onClick={() => m.mutate(mine ? null : r)}
            className={cn(
              'flex h-8 min-w-11 items-center justify-center gap-1 rounded-full border px-2.5 text-sm tabular-nums transition-colors',
              mine
                ? 'border-board-3 bg-board-3/10 dark:border-gold dark:bg-gold/15'
                : 'border-line hover:bg-line-2',
            )}
          >
            <span aria-hidden="true">{r}</span>
            {n > 0 && <span className="text-xs font-medium">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Feed({ args, empty }: { args: FeedArgs; empty?: React.ReactNode }) {
  const q = useInfiniteQuery({
    queryKey: ck.feed(args),
    queryFn: ({ pageParam }) => communityApi.feed(args, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  if (q.isLoading) return <div className="h-40 animate-pulse rounded-xl bg-line-2" aria-busy="true" />;
  if (q.isError) return <p className="text-sm text-bad">Could not load activity.</p>;
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (!items.length)
    return (
      empty ?? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          Nothing yet. 100% days, streaks and goals show up here.
        </p>
      )
    );
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-line-2 rounded-xl border border-line bg-surface">
        {items.map((e) => {
          const d = describeEvent(e);
          return (
            <li key={e.id} className="flex gap-3 p-4">
              <Avatar name={e.user.displayName} url={e.user.avatarUrl} />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm">
                  <span aria-hidden="true" className="mr-1">
                    {d.icon}
                  </span>
                  <Link to={`/u/${e.user.username}`} className="font-semibold hover:underline">
                    {e.mine ? 'You' : e.user.displayName}
                  </Link>{' '}
                  {d.text}
                  <span className="text-muted"> · {timeAgo(e.createdAt)}</span>
                </p>
                <Reactions event={e} args={args} />
              </div>
            </li>
          );
        })}
      </ul>
      {q.hasNextPage && (
        <div className="text-center">
          <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
}
