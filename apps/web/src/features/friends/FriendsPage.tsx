import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { socialApi, sk } from '../../api/social';
import { Button } from '../../components/ui/Button';
import { useDebounced } from '../../lib/useDebounced';
import { cn } from '../../lib/cn';
import { useAuth } from '../../auth/AuthProvider';
import { PersonRow } from './PersonRow';
import { useSocialAction } from './useSocial';
import { Feed } from '../feed/Feed';

const TABS = [
  ['friends', 'Friends'],
  ['activity', 'Activity'],
  ['requests', 'Requests'],
  ['find', 'Find people'],
  ['blocked', 'Blocked'],
] as const;
type Tab = (typeof TABS)[number][0];

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{children}</p>
);
const List = ({ children }: { children: React.ReactNode }) => (
  <ul className="divide-y divide-line-2 rounded-xl border border-line bg-surface px-4">{children}</ul>
);

function FriendsList() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: sk.friends, queryFn: socialApi.friends });
  const unfriend = useSocialAction(socialApi.unfriend, 'Removed from friends');
  if (q.isLoading) return <div className="h-32 animate-pulse rounded-xl bg-line-2" />;
  if (!q.data?.length)
    return (
      <Empty>
        No friends yet.{' '}
        <Link to="?tab=find" className="font-medium text-ink underline underline-offset-4">
          Find people
        </Link>{' '}
        or share your username: <b>@{user?.username}</b>
      </Empty>
    );
  return (
    <List>
      {q.data.map((f) => (
        <PersonRow
          key={f.user.id}
          user={f.user}
          meta={
            <>
              {f.today !== undefined && (
                <span className="font-medium text-ink">Today {f.today == null ? '–' : `${f.today}%`}</span>
              )}
              {f.today !== undefined && f.streak !== undefined && ' · '}
              {f.streak !== undefined && <span>🔥 {f.streak}</span>}
            </>
          }
          actions={
            <Button
              variant="ghost"
              className="h-8 px-3 text-xs"
              loading={unfriend.isPending && unfriend.variables === f.user.id}
              onClick={() => unfriend.mutate(f.user.id)}
              aria-label={`Remove ${f.user.displayName} from friends`}
            >
              Remove
            </Button>
          }
        />
      ))}
    </List>
  );
}

function Requests() {
  const incoming = useQuery({ queryKey: sk.requests('in'), queryFn: () => socialApi.requests('in') });
  const outgoing = useQuery({ queryKey: sk.requests('out'), queryFn: () => socialApi.requests('out') });
  const accept = useSocialAction(socialApi.accept, "You're now friends");
  const decline = useSocialAction(socialApi.decline);
  const cancel = useSocialAction(socialApi.cancel, 'Request cancelled');
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Waiting for you</h2>
        {incoming.data?.length ? (
          <List>
            {incoming.data.map((r) => (
              <PersonRow
                key={r.id}
                user={r.user}
                actions={
                  <>
                    <Button className="h-8 px-3 text-xs" onClick={() => accept.mutate(r.id)}>
                      Accept
                    </Button>
                    <Button
                      variant="secondary"
                      className="h-8 px-3 text-xs"
                      onClick={() => decline.mutate(r.id)}
                    >
                      Decline
                    </Button>
                  </>
                }
              />
            ))}
          </List>
        ) : (
          <Empty>No requests waiting.</Empty>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">You sent</h2>
        {outgoing.data?.length ? (
          <List>
            {outgoing.data.map((r) => (
              <PersonRow
                key={r.id}
                user={r.user}
                meta="waiting"
                actions={
                  <Button variant="ghost" className="h-8 px-3 text-xs" onClick={() => cancel.mutate(r.id)}>
                    Cancel
                  </Button>
                }
              />
            ))}
          </List>
        ) : (
          <Empty>You have no requests waiting on others.</Empty>
        )}
      </section>
    </div>
  );
}

function FindPeople() {
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const results = useQuery({
    queryKey: sk.search(q),
    queryFn: () => socialApi.search(q),
    enabled: q.length > 0,
  });
  const add = useSocialAction(socialApi.sendRequest, (r) =>
    r.status === 'accepted' ? "They'd already asked you. You're now friends!" : 'Request sent',
  );
  const accept = useSocialAction(socialApi.accept, "You're now friends");
  return (
    <div className="space-y-4">
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search by username or name"
        aria-label="Search people"
        className="h-11 w-full max-w-md rounded-lg border border-line bg-surface px-3 text-sm"
      />
      {!q ? (
        <p className="text-sm text-muted">
          People with a private profile or an unconfirmed email don't appear here. You can still add someone
          by typing their exact username.
        </p>
      ) : results.isLoading ? (
        <div className="h-24 animate-pulse rounded-xl bg-line-2" />
      ) : results.data?.items.length ? (
        <List>
          {results.data.items.map((u) => (
            <PersonRow
              key={u.id}
              user={u}
              actions={
                u.relation === 'friends' || u.relation === 'request_sent' ? (
                  <span className="text-sm text-muted">
                    {u.relation === 'friends' ? 'Friends' : 'Request sent'}
                  </span>
                ) : u.relation === 'request_received' ? (
                  <Button className="h-8 px-3 text-xs" onClick={() => accept.mutate(u.requestId!)}>
                    Accept request
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    loading={add.isPending && add.variables === u.username}
                    onClick={() => add.mutate(u.username)}
                    aria-label={`Add ${u.displayName} as a friend`}
                  >
                    Add friend
                  </Button>
                )
              }
            />
          ))}
        </List>
      ) : (
        <div className="space-y-3">
          <Empty>Nobody found for “{q}”.</Empty>
          {/^@?[a-z0-9_]{3,20}$/i.test(q) && (
            <Button
              variant="secondary"
              loading={add.isPending}
              onClick={() => add.mutate(q.replace(/^@/, ''))}
            >
              Send a request to @{q.replace(/^@/, '').toLowerCase()} anyway
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Blocked() {
  const q = useQuery({ queryKey: sk.blocked, queryFn: socialApi.blocked });
  const unblock = useSocialAction(socialApi.unblock, 'Unblocked');
  if (!q.data?.length) return <Empty>You haven't blocked anyone.</Empty>;
  return (
    <List>
      {q.data.map((u) => (
        <PersonRow
          key={u.id}
          user={u}
          actions={
            <Button variant="secondary" className="h-8 px-3 text-xs" onClick={() => unblock.mutate(u.id)}>
              Unblock
            </Button>
          }
        />
      ))}
    </List>
  );
}

export function FriendsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'friends') as Tab;
  const incoming = useQuery({ queryKey: sk.requests('in'), queryFn: () => socialApi.requests('in') });
  const waiting = incoming.data?.length ?? 0;
  return (
    <div className="max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Friends</h1>
          <p className="text-sm text-muted">
            See how your friends are doing. You choose what they see of yours in{' '}
            <Link to="/settings/privacy" className="underline underline-offset-4">
              Settings → Privacy
            </Link>
            .
          </p>
        </div>
        <Link to="/groups" className="text-sm font-medium underline underline-offset-4">
          Your groups →
        </Link>
      </header>
      <nav
        aria-label="Friends sections"
        className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0"
      >
        {TABS.map(([t, label]) => (
          <button
            key={t}
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => setParams(t === 'friends' ? {} : { tab: t })}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap',
              tab === t
                ? 'border-board-3 text-ink dark:border-gold'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {label}
            {t === 'requests' && waiting > 0 && (
              <span className="rounded-full bg-bad px-1.5 text-[11px] leading-4 text-white">{waiting}</span>
            )}
          </button>
        ))}
      </nav>
      {tab === 'friends' && <FriendsList />}
      {tab === 'activity' && <Feed args={{ scope: 'friends' }} />}
      {tab === 'requests' && <Requests />}
      {tab === 'find' && <FindPeople />}
      {tab === 'blocked' && <Blocked />}
    </div>
  );
}
