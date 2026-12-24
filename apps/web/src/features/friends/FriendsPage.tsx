import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { socialApi, sk } from '../../api/social';
import { PageHeader } from '../../components/layout/PageHeader';
import { PeopleTabs } from '../../components/layout/PageTabs';
import { InviteLink } from '../../components/social/InviteLink';
import { Button } from '../../components/ui/Button';
import { Chips } from '../../components/ui/Choice';
import { Empty } from '../../components/ui/Empty';
import { Icon, MiniLock } from '../../components/ui/Icon';
import { useDebounced } from '../../lib/useDebounced';
import { Feed } from '../feed/Feed';
import { PersonRow } from './PersonRow';
import { useSocialAction } from './useSocial';

const TABS = ['friends', 'activity', 'requests', 'find', 'blocked'] as const;
type Tab = (typeof TABS)[number];

const Waiting = () => <div className="h-40 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />;
const List = ({ label, children }: { label: string; children: ReactNode }) => (
  <ul aria-label={label} className="card divide-y-2 divide-line-2">
    {children}
  </ul>
);

function FriendsList() {
  const q = useQuery({ queryKey: sk.friends, queryFn: socialApi.friends });
  if (q.isLoading) return <Waiting />;
  if (!q.data?.length)
    return (
      <Empty title="No friends here yet" mood="happy">
        <p>People keep going longer together. Send your link to one friend to start.</p>
        <InviteLink />
        <p>
          or{' '}
          <Link to="?tab=find" className="textlink text-ink">
            find someone by name
          </Link>
        </p>
      </Empty>
    );
  return (
    <List label="Friends">
      {q.data.map((f) => (
        <PersonRow
          key={f.user.id}
          user={f.user}
          meta={
            f.today === undefined
              ? undefined
              : f.today == null
                ? 'Nothing done yet today'
                : `${f.today}% today`
          }
          actions={
            <span className="flex items-center gap-3 font-extrabold">
              {f.streak !== undefined && f.streak > 0 && (
                <span
                  className="flex items-center gap-1.5"
                  title={`${f.streak} ${f.streak === 1 ? 'day' : 'days'} in a row`}
                >
                  <MiniLock className="size-4.5" />
                  {f.streak}
                  <span className="sr-only">{f.streak === 1 ? 'day in a row' : 'days in a row'}</span>
                </span>
              )}
              <Icon name="next" className="size-5 text-muted" />
            </span>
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
  if (incoming.isLoading || outgoing.isLoading) return <Waiting />;
  if (!incoming.data?.length && !outgoing.data?.length)
    return (
      <Empty title="No requests waiting">
        <p>When someone asks to be your friend, you accept them here.</p>
      </Empty>
    );
  return (
    <div className="space-y-6">
      {!!incoming.data?.length && (
        <section className="space-y-2">
          <h2 className="display px-1 text-xl">Waiting for you</h2>
          <List label="Waiting for you">
            {incoming.data.map((r) => (
              <PersonRow
                key={r.id}
                user={r.user}
                actions={
                  <>
                    <Button onClick={() => accept.mutate(r.id)}>Accept</Button>
                    <Button variant="ghost" onClick={() => decline.mutate(r.id)}>
                      Decline
                    </Button>
                  </>
                }
              />
            ))}
          </List>
        </section>
      )}
      {!!outgoing.data?.length && (
        <section className="space-y-2">
          <h2 className="display px-1 text-xl">You asked</h2>
          <List label="You asked">
            {outgoing.data.map((r) => (
              <PersonRow
                key={r.id}
                user={r.user}
                meta="Has not answered yet"
                actions={
                  <Button variant="ghost" onClick={() => cancel.mutate(r.id)}>
                    Cancel
                  </Button>
                }
              />
            ))}
          </List>
        </section>
      )}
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
  const exact = q.replace(/^@/, '').toLowerCase();
  return (
    <div className="space-y-4">
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search by username or name"
        aria-label="Search people"
        className="field h-12! w-full"
      />
      {!q ? (
        <section className="card space-y-3 p-5 text-center">
          <p className="text-lg font-extrabold">Or send them your link</p>
          <InviteLink />
          <p className="text-muted">
            Private profiles don't show up in the search. Type the exact username to ask them anyway.
          </p>
        </section>
      ) : results.isLoading ? (
        <Waiting />
      ) : results.data?.items.length ? (
        <List label="People">
          {results.data.items.map((u) => (
            <PersonRow
              key={u.id}
              user={u}
              actions={
                u.relation === 'friends' || u.relation === 'request_sent' ? (
                  <span className="font-semibold text-muted">
                    {u.relation === 'friends' ? 'Friends' : 'Request sent'}
                  </span>
                ) : u.relation === 'request_received' ? (
                  <Button onClick={() => accept.mutate(u.requestId!)}>Accept request</Button>
                ) : (
                  <Button
                    loading={add.isPending && add.variables === u.username}
                    onClick={() => add.mutate(u.username)}
                    aria-label={`Add ${u.displayName} as a friend`}
                  >
                    Add
                  </Button>
                )
              }
            />
          ))}
        </List>
      ) : (
        <Empty title={`Nobody found for “${q}”`} mood="sleepy">
          {/^[a-z0-9_]{3,20}$/.test(exact) && (
            <Button variant="secondary" loading={add.isPending} onClick={() => add.mutate(exact)}>
              Send a request to @{exact} anyway
            </Button>
          )}
        </Empty>
      )}
    </div>
  );
}

function Blocked() {
  const q = useQuery({ queryKey: sk.blocked, queryFn: socialApi.blocked });
  const unblock = useSocialAction(socialApi.unblock, 'Unblocked');
  if (q.isLoading) return <Waiting />;
  if (!q.data?.length)
    return (
      <Empty title="You haven't blocked anyone">
        <Link to="/friends" className="textlink text-ink">
          Back to your friends
        </Link>
      </Empty>
    );
  return (
    <List label="Blocked people">
      {q.data.map((u) => (
        <PersonRow
          key={u.id}
          user={u}
          actions={
            <Button variant="secondary" onClick={() => unblock.mutate(u.id)}>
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
  const tab: Tab = TABS.find((t) => t === params.get('tab')) ?? 'friends';
  const friends = useQuery({ queryKey: sk.friends, queryFn: socialApi.friends });
  const incoming = useQuery({ queryKey: sk.requests('in'), queryFn: () => socialApi.requests('in') });
  const waiting = incoming.data?.length ?? 0;
  const n = friends.data?.length ?? 0;
  return (
    <>
      <PageHeader
        title={tab === 'blocked' ? 'Blocked people' : 'Friends'}
        sub={n ? `${n} ${n === 1 ? 'friend' : 'friends'} on Lock-in` : 'Better together'}
      />
      <PeopleTabs />
      <div className="max-w-2xl space-y-4">
        <Chips<Tab>
          label="Friends sections"
          options={[
            { value: 'friends', label: 'My friends' },
            { value: 'activity', label: 'Activity' },
            {
              value: 'requests',
              label: waiting ? (
                <>
                  Requests{' '}
                  <span className="ml-1 rounded-full bg-bad px-2 py-0.5 text-surface">{waiting}</span>
                </>
              ) : (
                'Requests'
              ),
            },
            { value: 'find', label: 'Add', name: 'Add friends' },
          ]}
          value={tab}
          onChange={(t) => setParams(t === 'friends' ? {} : { tab: t })}
        />
        {tab === 'friends' && <FriendsList />}
        {tab === 'activity' && <Feed args={{ scope: 'friends' }} />}
        {tab === 'requests' && <Requests />}
        {tab === 'find' && <FindPeople />}
        {tab === 'blocked' && <Blocked />}
        {tab === 'friends' && (
          <p className="px-1 text-[15px] text-muted">
            <Link to="/settings/privacy" className="textlink">
              What friends see
            </Link>
            <Link to="?tab=blocked" className="textlink ml-5">
              Blocked people
            </Link>
          </p>
        )}
      </div>
    </>
  );
}
