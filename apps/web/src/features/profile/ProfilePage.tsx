import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { aboutLine, daysBetween, nowIn, type ProfileDto } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { HttpError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { Avatar } from '../../components/social/Avatar';
import { Button } from '../../components/ui/Button';
import { ReadoutCard } from '../today/Readout';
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
  const small = 'h-9 px-3';

  if (p.relation === 'self')
    return (
      <Button variant="secondary" className={small} onClick={() => navigate('/settings/profile')}>
        Edit profile
      </Button>
    );
  if (p.relation === 'blocked')
    return (
      <Button variant="secondary" className={small} onClick={() => unblock.mutate(p.id)}>
        Unblock
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      {p.relation === 'none' && (
        <Button className={small} loading={add.isPending} onClick={() => add.mutate(p.username)}>
          Add friend
        </Button>
      )}
      {p.relation === 'request_sent' && (
        <Button variant="secondary" className={small} onClick={() => cancel.mutate(p.requestId!)}>
          Cancel request
        </Button>
      )}
      {p.relation === 'request_received' && (
        <>
          <Button className={small} onClick={() => accept.mutate(p.requestId!)}>
            Accept request
          </Button>
          <Button variant="secondary" className={small} onClick={() => decline.mutate(p.requestId!)}>
            Decline
          </Button>
        </>
      )}
      {p.relation === 'friends' && (
        <Button variant="secondary" className={small} onClick={() => unfriend.mutate(p.id)}>
          Remove friend
        </Button>
      )}
      <Button variant="ghost" className={`${small} text-bad`} onClick={() => block.mutate(p.id)}>
        Block
      </Button>
    </div>
  );
}

export function ProfilePage() {
  const { username = '' } = useParams();
  const { user } = useAuth();
  const q = useQuery({ queryKey: sk.profile(username), queryFn: () => socialApi.profile(username) });

  if (q.isLoading) return <div className="h-64 animate-pulse rounded-xl bg-line-2" aria-busy="true" />;
  if (q.error)
    return (
      <div className="mx-auto max-w-md space-y-3 py-16 text-center">
        <h1 className="text-xl font-semibold">Profile not available</h1>
        <p className="text-sm text-muted">
          {q.error instanceof HttpError && q.error.status === 404
            ? "There's no one with that username, or their profile is private."
            : 'Could not load this profile. Try again.'}
        </p>
        <Link to="/friends?tab=find" className="text-sm font-medium underline underline-offset-4">
          Find people
        </Link>
      </div>
    );
  const p = q.data!;
  const s = p.stats;
  const goal = s.mainGoal;
  const about = aboutLine(s.about);
  const first = p.displayName.split(' ')[0];
  const today = s.today?.date ?? nowIn(user?.timezone ?? 'UTC').date;
  const daysLeft = goal?.targetDate && !goal.done ? daysBetween(today, goal.targetDate) : null;

  return (
    <div className="max-w-4xl space-y-6">
      <header className="flex flex-wrap items-start gap-4">
        <Avatar name={p.displayName} url={p.avatarUrl} size="lg" />
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{p.displayName}</h1>
          <p className="text-sm text-muted">
            @{p.username} · {p.friendCount} {p.friendCount === 1 ? 'friend' : 'friends'} · joined{' '}
            {monthLabel(p.joinedAt.slice(0, 7))}
          </p>
          {(about || p.country) && (
            <p className="text-sm font-medium">
              {[about, p.country && countryName(p.country)].filter(Boolean).join(' · ')}
            </p>
          )}
          {p.bio && <p className="text-sm">{p.bio}</p>}
          {p.relation === 'friends' && <p className="text-xs font-medium text-good">Friends</p>}
          {p.groupsInCommon.length > 0 && (
            <p className="text-xs text-muted">
              In your groups:{' '}
              {p.groupsInCommon.map((g, i) => (
                <span key={g.id}>
                  {i > 0 && ', '}
                  <Link to={`/groups/${g.id}`} className="underline underline-offset-2">
                    {g.name}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
        <RelationButtons p={p} />
      </header>

      {!p.canSeeStats ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          {p.relation === 'blocked'
            ? "You've blocked this person."
            : p.visibility === 'private'
              ? `${first} keeps their progress private.`
              : `${first} shares their progress with friends only.`}
        </p>
      ) : (
        <>
          {p.relation === 'self' && (
            <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
              <h2 className="font-semibold">Who can see your progress</h2>
              <SharingChoice />
              <p className="text-sm text-muted">
                Choose exactly which numbers they see in{' '}
                <Link to="/settings/privacy" className="underline underline-offset-4">
                  Settings → Privacy
                </Link>
                .
              </p>
            </section>
          )}
          {goal && (
            <section className="rounded-xl border border-line bg-surface p-4">
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">Main goal</p>
              <p className="mt-1 font-medium">
                {goal.title}
                {goal.company && <span className="text-muted"> · {goal.company}</span>}
              </p>
              <p className="text-sm text-muted">
                {goal.done
                  ? 'Achieved 🎉'
                  : daysLeft != null
                    ? daysLeft >= 0
                      ? `${daysLeft} days left`
                      : `${-daysLeft} days past the target date`
                    : 'No target date'}
              </p>
            </section>
          )}
          <section aria-label="Shared numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {s.today && (
              <ReadoutCard label="Today" value={s.today.score == null ? '–' : `${s.today.score}%`} />
            )}
            {s.week && (
              <ReadoutCard label="This week" value={s.week.score == null ? '–' : `${s.week.score}%`} />
            )}
            {s.streak && (
              <ReadoutCard
                label="Streak"
                value={`${s.streak.current} ${s.streak.current === 1 ? 'day' : 'days'}`}
              />
            )}
            {s.streak && (
              <ReadoutCard
                label="Best streak"
                value={`${s.streak.best} ${s.streak.best === 1 ? 'day' : 'days'}`}
              />
            )}
          </section>
          {s.sharesDayPlan && (p.relation === 'friends' || p.relation === 'self') && (
            <Link
              to={`/u/${p.username}/day/${today}`}
              className="inline-block text-sm font-medium underline underline-offset-4"
            >
              See {p.relation === 'self' ? 'your' : 'their'} plan for today →
            </Link>
          )}
          {s.heatmap && <ReportCard username={p.username} name={first!} self={p.relation === 'self'} />}
          {s.heatmap && (
            <section className="rounded-xl border border-line bg-surface p-4">
              <h2 className="mb-3 font-semibold">{today.slice(0, 4)}</h2>
              <YearHeatmap
                year={Number(today.slice(0, 4))}
                today={today}
                scores={new Map(s.heatmap.map((d) => [d.date, d.score]))}
                linkFor={() => null}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
