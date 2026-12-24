import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { NotificationDto } from '@lockin/shared';
import { communityApi, ck } from '../../api/community';
import { timeAgo } from '../../lib/dates';
import { cn } from '../../lib/cn';
import { LockBuddy } from '../lock/LockBuddy';
import { Icon } from '../ui/Icon';
import { Avatar } from '../social/Avatar';

const EVENT_WORD: Record<string, string> = {
  perfect_day: '100% day',
  streak: 'streak',
  best_week: 'best week',
  group_join: 'group join',
  goal_achieved: 'goal',
};

/** The sentence and the page a notification opens. Payload shapes are listed on NotificationDto. */
export function describeNotification(n: NotificationDto): { text: string; to: string } {
  const who = n.actor?.displayName ?? 'Someone';
  const p = n.payload;
  switch (n.type) {
    case 'friend_request':
      return { text: `${who} sent you a friend request`, to: '/friends?tab=requests' };
    case 'friend_accepted':
      return {
        text: `${who} accepted your friend request`,
        to: n.actor ? `/u/${n.actor.username}` : '/friends',
      };
    case 'group_join':
      return {
        text: `${who} joined ${String(p.groupName ?? 'your group')}`,
        to: `/groups/${String(p.groupId)}`,
      };
    case 'reaction':
      return {
        text: `${who} reacted ${String(p.emoji ?? '')} to your ${EVENT_WORD[String(p.eventType)] ?? 'update'}`,
        to: '/friends?tab=activity',
      };
    case 'passed_you':
      return { text: `${who} passed you on this week's leaderboard`, to: '/leaderboard' };
    case 'streak_risk':
      return {
        text: p.freeDayOn
          ? `Today is at ${String(p.score ?? 0)}%. Lock it to keep your ${String(p.streak)} days in a row.`
          : `Today is at ${String(p.score ?? 0)}%. If you skip it, that uses your free day this week.`,
        to: '/today',
      };
  }
}

/** Bell in the top bar: unread count (checked every 60 s while the tab is open) and a dropdown list. */
export function NotificationBell() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = useQuery({
    queryKey: ck.unread,
    queryFn: communityApi.unreadCount,
    refetchInterval: 60_000,
    staleTime: 55_000,
  });
  const list = useInfiniteQuery({
    queryKey: ck.notifications,
    queryFn: ({ pageParam }) => communityApi.notifications(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: open,
  });
  const markRead = useMutation({
    mutationFn: communityApi.markRead,
    onSettled: () => qc.invalidateQueries({ queryKey: ck.notifications }),
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const count = unread.data?.count ?? 0;
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  const openItem = (n: NotificationDto) => {
    if (!n.read) markRead.mutate({ ids: [n.id] });
    setOpen(false);
    navigate(describeNotification(n).to);
  };

  return (
    <div ref={box} className="relative" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative grid size-10 place-items-center rounded-xl text-muted hover:bg-line-2 hover:text-ink"
        aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
      >
        <Icon name="bell" className="size-5.5" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-bad px-1 text-center text-[11px] leading-4 font-extrabold text-surface"
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-2 top-14 z-30 max-h-[70dvh] overflow-y-auto rounded-2xl border-2 border-line bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96"
        >
          <div className="sticky top-0 flex items-center justify-between border-b-2 border-line-2 bg-surface px-4 py-3">
            <h2 className="display text-xl">Notifications</h2>
            <button
              className="text-[15px] font-bold text-muted hover:text-ink disabled:opacity-50"
              disabled={!count || markRead.isPending}
              onClick={() => {
                qc.setQueryData(ck.unread, { count: 0 });
                markRead.mutate({ all: true });
              }}
            >
              Mark all read
            </button>
          </div>
          {list.isLoading ? (
            <div className="m-4 h-24 animate-pulse rounded-lg bg-line-2" aria-busy="true" />
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-muted">You're all caught up.</p>
          ) : (
            <ul className="divide-y-2 divide-line-2">
              {items.map((n) => {
                const d = describeNotification(n);
                return (
                  <li key={n.id}>
                    <button
                      onClick={() => openItem(n)}
                      className={cn(
                        'flex w-full gap-3 px-4 py-3 text-left hover:bg-line-2',
                        !n.read && 'bg-accent-soft',
                      )}
                    >
                      {n.actor ? (
                        <Avatar
                          name={n.actor.displayName}
                          url={n.actor.avatarUrl}
                          lock={n.actor.lock}
                          size="sm"
                        />
                      ) : (
                        <LockBuddy mood="sleepy" open={false} className="w-8 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-[15px]', !n.read && 'font-bold')}>{d.text}</span>
                        <span className="block text-sm text-muted">{timeAgo(n.createdAt)}</span>
                      </span>
                      {!n.read && (
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-bad">
                          <span className="sr-only">Unread</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {list.hasNextPage && (
            <button
              className="w-full border-t-2 border-line-2 py-2.5 text-[15px] font-bold text-muted hover:text-ink"
              onClick={() => list.fetchNextPage()}
            >
              Older
            </button>
          )}
        </div>
      )}
    </div>
  );
}
