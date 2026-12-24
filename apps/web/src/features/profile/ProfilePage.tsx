import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { aboutLine, daysBetween, nowIn, type ProfileDto } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { HttpError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { Avatar } from '../../components/social/Avatar';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { YearHeatmap } from '../progress/YearHeatmap';
import { useSocialAction } from '../friends/useSocial';
import { ReportCard } from './ReportCard';
import { SharingChoice } from '../../components/social/SharingChoice';
import { countryName } from '../../lib/countries';
import { monthLabel } from '../../lib/dates';

function RelationButtons({ p }: { p: ProfileDto }) {
  const navigate = useNavigate();
  const add = useSocialAction(socialApi.sendRequest, (r) =>
    r.status === 'accepted' ? "You're now friends" : 'Request sent',
  );
  const accept = useSocialAction(socialApi.accept, "You're now friends");
  const decline = useSocialAction(socialApi.decline);
  const cancel = useSocialAction(socialApi.cancel, 'Request cancelled');
  const unfriend = useSocialAction(socialApi.unfriend, 'Removed from friends');
  const block = useSocialAction(socialApi.block, 'Blocked');
  const unblock = useSocialAction(socialApi.unblock, 'Unblocked');

  if (p.relation === 'self')
    return (
      <Button variant="secondary" onClick={() => navigate('/settings/profile')}>
        Edit profile
      </Button>
    );
  if (p.relation === 'blocked')
    return (
      <Button variant="secondary" onClick={() => unblock.mutate(p.id)}>
        Unblock
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      {p.relation === 'none' && (
        <Button loading={add.isPending} onClick={() => add.mutate(p.username)}>
          Add friend
        </Button>
      )}
      {p.relation === 'request_sent' && (
        <Button variant="secondary" onClick={() => cancel.mutate(p.requestId!)}>
          Cancel request
        </Button>
      )}
      {p.relation === 'request_received' && (
        <>
          <Button onClick={() => accept.mutate(p.requestId!)}>Accept request</Button>
          <Button variant="secondary" onClick={() => decline.mutate(p.requestId!)}>
            Decline
          </Button>
        </>
      )}
      {p.relation === 'friends' && (
        <Button variant="secondary" onClick={() => unfriend.mutate(p.id)}>
          Remove friend
        </Button>
      )}
      <Button variant="ghost" className="text-bad!" onClick={() => block.mutate(p.id)}>
        Block
      </Button>
    </div>
  );
}

/** The three numbers under each other's names, like on any profile people know. */
function Counts({ items }: { items: ReadonlyArray<{ label: string; value: number }> }) {
  return (
    <ul className="grid max-w-sm flex-1 auto-cols-fr grid-flow-col gap-2 text-center">
      {items.map((i) => (
        <li key={i.label}>
          <span className="display block text-3xl leading-9">{i.value}</span>
          <span className="block text-sm font-semibold text-muted">{i.label}</span>
        </li>
      ))}
    </ul>
  );
}

const pct = (n: number | null) => (n == null ? '–' : `${n}%`);

export function ProfilePage() {
  const { username = '' } = useParams();
  const { user } = useAuth();
  const q = useQuery({ queryKey: sk.profile(username), queryFn: () => socialApi.profile(username) });

  if (q.isLoading) return <div className="h-64 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />;
  if (q.error)
    return (
      <>
        <PageHeader title="Profile not available" />
        <Empty title="We can't show this one" mood="shy">
          <p>
            {q.error instanceof HttpError && q.error.status === 404
              ? "There's no one with that username, or their profile is private."
              : 'Could not load this profile. Try again in a moment.'}
          </p>
          <Link to="/friends?tab=find" className="textlink text-ink">
            Find people
          </Link>
        </Empty>
      </>
    );
  const p = q.data!;
  const s = p.stats;
  const self = p.relation === 'self';
  const goal = s.mainGoal;
  const about = [aboutLine(s.about), p.country && countryName(p.country)].filter(Boolean).join(', ');
  const first = p.displayName.split(' ')[0]!;
  const today = s.today?.date ?? nowIn(user?.timezone ?? 'UTC').date;
  const line = s.streakAt ?? 60;
  const daysLeft = goal?.targetDate && !goal.done ? daysBetween(today, goal.targetDate) : null;
  const scores = [
    s.today && { label: 'Today', value: pct(s.today.score) },
    s.week && { label: 'This week', value: pct(s.week.score) },
  ].filter((x) => x !== undefined);

  return (
    <>
      <PageHeader title={p.displayName} sub={`@${p.username}`} />
      <div className="max-w-3xl space-y-5">
        <section aria-label="About" className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-4 sm:gap-8">
            <Avatar name={p.displayName} url={p.avatarUrl} lock={p.lock} size="lg" />
            <Counts
              items={[
                ...(s.streak
                  ? [
                      { label: 'day streak', value: s.streak.current },
                      { label: 'best', value: s.streak.best },
                    ]
                  : []),
                { label: p.friendCount === 1 ? 'friend' : 'friends', value: p.friendCount },
              ]}
            />
          </div>
          <div className="space-y-1">
            {about && <p className="font-bold">{about}</p>}
            {p.bio && <p>{p.bio}</p>}
            <p className="text-[15px] text-muted">
              {p.relation === 'friends' && 'You are friends. '}
              Here since {monthLabel(p.joinedAt.slice(0, 7))}.
              {p.groupsInCommon.length > 0 && (
                <>
                  {' '}
                  Also in{' '}
                  {p.groupsInCommon.map((g, i) => (
                    <span key={g.id}>
                      {i > 0 && ', '}
                      <Link to={`/groups/${g.id}`} className="textlink">
                        {g.name}
                      </Link>
                    </span>
                  ))}
                  .
                </>
              )}
            </p>
          </div>
          <RelationButtons p={p} />
        </section>

        {!p.canSeeStats ? (
          <Empty
            title={
              p.relation === 'blocked'
                ? "You've blocked this person"
                : p.visibility === 'private'
                  ? `${first} keeps their progress private`
                  : `${first} shares their progress with friends only`
            }
            mood="shy"
          />
        ) : (
          <>
            {goal && (
              <section aria-label="Main goal" className="card p-5 sm:p-6">
                <h2 className="font-semibold text-muted">{goal.done ? 'Goal reached' : 'Working towards'}</h2>
                <p className="display text-2xl">
                  {goal.title}
                  {goal.company && <span className="text-muted">, {goal.company}</span>}
                </p>
                {!goal.done && daysLeft != null && (
                  <p className="text-[15px] text-muted">
                    {daysLeft >= 0
                      ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
                      : `${-daysLeft} days past the date`}
                  </p>
                )}
              </section>
            )}
            {(scores.length > 0 || (s.sharesDayPlan && (p.relation === 'friends' || self))) && (
              <section
                aria-label="Shared numbers"
                className="card flex flex-wrap items-center gap-x-12 gap-y-4 p-5 sm:p-6"
              >
                {scores.map((x) => (
                  <p key={x.label}>
                    <span className="block text-sm font-semibold text-muted">{x.label}</span>
                    <span className="display text-[1.75rem] leading-9">{x.value}</span>
                  </p>
                ))}
                {s.sharesDayPlan && (p.relation === 'friends' || self) && (
                  <Link to={`/u/${p.username}/day/${today}`} className="textlink sm:ml-auto">
                    {self ? 'Your' : `${first}'s`} plan for today
                  </Link>
                )}
              </section>
            )}
            {s.heatmap && <ReportCard username={p.username} name={first} self={self} line={line} />}
            {s.heatmap && (
              <section className="card p-5 sm:p-6">
                <h2 className="display mb-3 text-xl">{today.slice(0, 4)}</h2>
                <YearHeatmap
                  year={Number(today.slice(0, 4))}
                  today={today}
                  line={line}
                  scores={new Map(s.heatmap.map((d) => [d.date, d.score]))}
                  linkFor={() => null}
                />
              </section>
            )}
            {self && (
              <section className="card space-y-3 p-5 sm:p-6">
                <h2 className="display text-xl">Who can see your progress</h2>
                <SharingChoice />
                <Link to="/settings/privacy" className="textlink inline-block text-[15px]">
                  Choose exactly what they see
                </Link>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
