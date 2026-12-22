import { InviteLink } from '../../components/social/InviteLink';
import { useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { STARTER_TEMPLATES, fmtDur, type ProfileVisibility } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { HttpError } from '../../api/client';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Logo } from '../../components/ui/Logo';
import { cn } from '../../lib/cn';

const STEPS = ['Your day', 'Main goal', 'Privacy', 'Invite friends', 'First plan'] as const;

function Choice({
  checked,
  onChange,
  name,
  title,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  name: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer gap-3 rounded-lg border p-3',
        checked ? 'border-board-3 bg-board-3/5 dark:border-gold' : 'border-line',
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 accent-board-3" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        {children && <span className="block text-xs text-muted">{children}</span>}
      </span>
    </label>
  );
}

/**
 * First-run setup, shown once after sign-up. Five short steps; everything can be changed later in Settings.
 * Nothing is saved until the last step, then one POST /me/onboarding stores it all.
 */
export function OnboardingPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const next = from && from.startsWith('/') && !from.startsWith('//') ? from : '/today';
  const [step, setStep] = useState(0);
  const [dayStart, setDayStart] = useState(user?.settings.dayStart ?? '06:00');
  const [streakAt, setStreakAt] = useState(String(user?.settings.streakAt ?? 60));
  const [goal, setGoal] = useState({ title: '', targetDate: '', company: '' });
  const [profile, setProfile] = useState<ProfileVisibility>(user?.privacy.profile ?? 'friends');
  const [starter, setStarter] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  if (user.onboarded) return <Navigate to="/today" replace />;

  const streakNum = Number(streakAt);
  const streakOk = /^\d+$/.test(streakAt) && streakNum >= 1 && streakNum <= 100;
  const canNext = step !== 0 || (streakOk && /^\d\d:\d\d$/.test(dayStart));

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await accountApi.onboarding({
        dayStart,
        streakAt: streakNum,
        mainGoal: goal.title.trim() ? goal : null,
        profile,
        starter,
      });
      setUser(me);
      navigate(next, { replace: true });
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'Could not reach the server. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-paper px-4 py-8">
      <div className="mx-auto max-w-xl space-y-6">
        <Logo />
        <div>
          <p className="text-sm text-muted">
            Step {step + 1} of {STEPS.length}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {step === 0 ? `Welcome, ${user.displayName.split(' ')[0]}` : STEPS[step]}
          </h1>
          <ol className="mt-3 grid grid-cols-4 gap-1" aria-hidden="true">
            {STEPS.map((s, i) => (
              <li
                key={s}
                className={cn('h-1.5 rounded-full', i <= step ? 'bg-board-3 dark:bg-gold' : 'bg-line')}
              />
            ))}
          </ol>
        </div>

        <div className="space-y-4 rounded-xl border border-line bg-surface p-5">
          {error && <Alert>{error}</Alert>}

          {step === 0 && (
            <>
              <p className="text-sm text-muted">
                Lock-in scores each day from your plan. Two things decide how: when your day starts, and the
                score that counts as a good day.
              </p>
              <TextField
                label="My day starts at"
                type="time"
                value={dayStart}
                onChange={(e) => setDayStart(e.target.value)}
                hint="Anything before this time counts as the day before. Night owls pick a later time."
              />
              <TextField
                label="A good day scores at least"
                inputMode="numeric"
                value={streakAt}
                onChange={(e) => setStreakAt(e.target.value)}
                error={streakOk ? undefined : '1 to 100'}
                hint="Days at or above this line build your streak. 60 is a good start."
              />
            </>
          )}

          {step === 1 && (
            <>
              <p className="text-sm text-muted">
                The one big thing you're working towards. It stays at the top of every page with a countdown.
                You can skip this.
              </p>
              <TextField
                label="Goal"
                placeholder="e.g. Pass the final exam"
                maxLength={120}
                value={goal.title}
                onChange={(e) => setGoal({ ...goal, title: e.target.value })}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Target date (optional)"
                  type="date"
                  value={goal.targetDate}
                  onChange={(e) => setGoal({ ...goal, targetDate: e.target.value })}
                />
                <TextField
                  label="Where or with whom (optional)"
                  maxLength={80}
                  value={goal.company}
                  onChange={(e) => setGoal({ ...goal, company: e.target.value })}
                />
              </div>
            </>
          )}

          {step === 2 && (
            <div role="radiogroup" aria-label="Who can see your profile" className="space-y-2">
              <p className="text-sm text-muted">
                Who can see your scores and streak? Your health data and notes are always private.
              </p>
              <Choice
                name="vis"
                checked={profile === 'public'}
                onChange={() => setProfile('public')}
                title="Everyone"
              >
                Show up on public leaderboards.
              </Choice>
              <Choice
                name="vis"
                checked={profile === 'friends'}
                onChange={() => setProfile('friends')}
                title="Friends only"
              >
                Only people you accept as friends.
              </Choice>
              <Choice
                name="vis"
                checked={profile === 'private'}
                onChange={() => setProfile('private')}
                title="Just me"
              >
                Nobody else sees your profile.
              </Choice>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-sm text-muted">
                Lock-in is better with people who keep you honest. Send friends your link; when they open it
                and press <b>Add friend</b>, you'll see each other on the leaderboard. Your username is{' '}
                <b>@{user.username}</b>.
              </p>
              <InviteLink />
              <p className="text-xs text-muted">
                You can skip this and find people later on the Friends page.
              </p>
            </div>
          )}

          {step === 4 && (
            <div role="radiogroup" aria-label="First plan" className="space-y-2">
              <p className="text-sm text-muted">
                Start today from an example plan, or with a blank page. Examples are just a starting point;
                edit anything.
              </p>
              <Choice
                name="starter"
                checked={starter === null}
                onChange={() => setStarter(null)}
                title="Blank day"
              >
                Add your own blocks.
              </Choice>
              {STARTER_TEMPLATES.map((t) => (
                <Choice
                  key={t.key}
                  name="starter"
                  checked={starter === t.key}
                  onChange={() => setStarter(t.key)}
                  title={t.name}
                >
                  {t.description} {t.blocks.length} blocks,{' '}
                  {fmtDur(t.blocks.reduce((a, b) => a + b.plannedMin, 0))}.
                </Choice>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <Button disabled={!canNext} onClick={() => setStep(step + 1)}>
              {step === 1 && !goal.title.trim() ? 'Skip' : 'Next'}
            </Button>
          ) : (
            <Button loading={busy} onClick={finish}>
              Start using Lock-in
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
