import type { ReactNode } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { REACTIONS, type FeedEventDto, type Paginated, type ReactionEmoji } from '@lockin/shared';
import { communityApi, ck, type FeedArgs } from '../../api/community';
import { Avatar } from '../../components/social/Avatar';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { useToast } from '../../components/feedback/Toast';
import { longDate, timeAgo } from '../../lib/dates';
import { cn } from '../../lib/cn';

const REACTION_NAME: Record<ReactionEmoji, string> = { '👏': 'Clap', '🔥': 'Fire', '💪': 'Strong' };

/** What happened, in words. Payload shapes are listed on FeedEventDto. */
export function describeEvent(e: FeedEventDto): ReactNode {
  const p = e.payload;
  switch (e.type) {
    case 'perfect_day':
      return <>finished everything on {longDate(String(p.date))}</>;
    case 'streak':
      return <>locked {p.days} days in a row</>;
    case 'best_week':
      return <>had a new best week: {p.score}%</>;
    case 'group_join':
      return (
        <>
          joined{' '}
          <Link to={`/groups/${String(p.groupId)}`} className="font-bold text-ink hover:underline">
            {p.groupName}
          </Link>
        </>
      );
    case 'goal_achieved':
      return (
        <>
          achieved their main goal: <b className="text-ink">{p.title}</b>
          {p.company && <>, {p.company}</>}
        </>
      );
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
            type="button"
            aria-pressed={mine}
            aria-label={`${REACTION_NAME[r]}${n ? `, ${n}` : ''}`}
            onClick={() => m.mutate(mine ? null : r)}
            className={cn(
              'flex h-10 min-w-13 items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 text-lg transition-[scale] active:scale-90',
              mine ? 'border-accent-edge bg-accent-soft' : 'border-line hover:border-steel',
            )}
          >
            <span aria-hidden="true">{r}</span>
            {n > 0 && <span className="text-[15px] font-bold">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Feed({ args, empty }: { args: FeedArgs; empty?: ReactNode }) {
  const q = useInfiniteQuery({
    queryKey: ck.feed(args),
    queryFn: ({ pageParam }) => communityApi.feed(args, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  if (q.isLoading) return <div className="h-40 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />;
  if (q.isError)
    return <p className="card p-5 text-bad">Could not load the activity. Try again in a moment.</p>;
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (!items.length)
    return (
      empty ?? (
        <Empty title="Quiet in here" mood="sleepy">
          <p>Finished days, streaks and goals of your friends show up here.</p>
        </Empty>
      )
    );
  return (
    <div className="space-y-3">
      <ul aria-label="Activity" className="card divide-y-2 divide-line-2">
        {items.map((e) => (
          <li key={e.id} className="flex gap-3.5 p-4 sm:px-5">
            <Avatar name={e.user.displayName} url={e.user.avatarUrl} lock={e.user.lock} />
            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="leading-snug">
                <Link to={`/u/${e.user.username}`} className="font-bold hover:underline">
                  {e.mine ? 'You' : e.user.displayName}
                </Link>{' '}
                {describeEvent(e)}
                <span className="block text-sm text-muted">{timeAgo(e.createdAt)}</span>
              </p>
              <Reactions event={e} args={args} />
            </div>
          </li>
        ))}
      </ul>
      {q.hasNextPage && (
        <div className="text-center">
          <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            Show older
          </Button>
        </div>
      )}
    </div>
  );
}
