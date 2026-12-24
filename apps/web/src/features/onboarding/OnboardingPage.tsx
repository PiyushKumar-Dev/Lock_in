import { useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  DEFAULT_LOCK,
  LOCKS,
  suggestionsFor,
  type About,
  type LockId,
  type ProfileVisibility,
  type Suggestion,
} from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { HttpError } from '../../api/client';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Logo } from '../../components/ui/Logo';
import { LockBuddy } from '../../components/lock/LockBuddy';
import { applyLock } from '../../components/lock/useLock';
import { cn } from '../../lib/cn';
import { colorAt } from '../sections/look';
import { AboutFields } from './AboutFields';

const STEPS = [
  'What do you do?',
  'What do you want to keep up with?',
  'What are you aiming for?',
  'Pick your lock',
] as const;
const MAX_PICKS = 20;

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
        'flex cursor-pointer gap-3 rounded-2xl border-2 p-3.5',
        checked ? 'border-accent-edge bg-accent-soft' : 'border-line',
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="mt-0.5 size-4.5 shrink-0 accent-[var(--accent-edge)]"
      />
      <span className="min-w-0">
        <span className="block font-bold">{title}</span>
        {children && <span className="block text-sm text-muted">{children}</span>}
      </span>
    </label>
  );
}

/**
 * First-run setup, shown once after sign-up: four short, skippable screens about the person. Everything can
 * be changed later. Nothing is saved until the last one, then one POST /me/onboarding stores it all.
 * It never makes a plan for them; scoring settings keep their defaults and live in Settings.
 */
export function OnboardingPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const next = from && from.startsWith('/') && !from.startsWith('//') ? from : '/today';
  const [step, setStep] = useState(0);
  const [about, setAbout] = useState<About>({ role: null, focus: null });
  const [picks, setPicks] = useState<Suggestion[]>([]);
  const [own, setOwn] = useState('');
  const [health, setHealth] = useState<boolean | null>(null);
  const [goal, setGoal] = useState({ title: '', targetDate: '', company: '' });
  const [lock, setLock] = useState<LockId>(user?.settings.lock ?? DEFAULT_LOCK);
  const [profile, setProfile] = useState<ProfileVisibility>(user?.privacy.profile ?? 'friends');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  if (user.onboarded) return <Navigate to={next} replace />;

  const wantsHealth = health ?? about.role === 'athlete';
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const picked = (name: string) => picks.some((p) => same(p.name, name));
  const suggested = suggestionsFor(about);
  // Their own ideas, and picks kept from before they changed an answer, stay visible.
  const choices = [...suggested, ...picks.filter((p) => !suggested.some((x) => same(x.name, p.name)))];
  const toggle = (x: Suggestion) =>
    setPicks((ps) =>
      ps.some((p) => same(p.name, x.name)) ? ps.filter((p) => !same(p.name, x.name)) : [...ps, x],
    );
  const addOwn = () => {
    const name = own.trim();
    if (name && !picked(name) && picks.length < MAX_PICKS)
      setPicks([...picks, suggested.find((x) => same(x.name, name)) ?? { name, icon: '' }]);
    setOwn('');
  };
  const skipping =
    (step === 0 && !about.role) || (step === 1 && !picks.length && !own.trim() && !wantsHealth);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await accountApi.onboarding({
        about,
        categories: picks.map((p, i) => ({ ...p, color: colorAt(i), inSidebar: true })),
        hiddenPages: wantsHealth ? [] : ['health'],
        mainGoal: goal.title.trim() ? goal : null,
        profile,
      });
      setUser(lock === me.settings.lock ? me : await accountApi.patchSettings({ lock }).catch(() => me));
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
          <p className="font-semibold text-muted">
            {step === 0
              ? `Welcome, ${user.displayName.split(' ')[0]}. Four quick questions to make this yours.`
              : `Step ${step + 1} of ${STEPS.length}`}
          </p>
          <h1 className="mt-1 text-3xl sm:text-4xl">{STEPS[step]}</h1>
          <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
            {STEPS.map((s, i) => (
              <li key={s} className={cn('h-2 rounded-full', i <= step ? 'bg-accent' : 'bg-line')} />
            ))}
          </ol>
        </div>

        <div className="card space-y-4 p-5 sm:p-6">
          {error && <Alert>{error}</Alert>}

          {step === 0 && <AboutFields value={about} onChange={setAbout} />}

          {step === 1 && (
            <>
              <p className="text-muted">
                Tap what matters to you, or add your own. Each one gets a page in your menu, and you can add,
                rename or remove them whenever you like.
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Things to keep up with">
                {choices.map((x) => (
                  <button
                    key={x.name}
                    type="button"
                    aria-pressed={picked(x.name)}
                    disabled={!picked(x.name) && picks.length >= MAX_PICKS}
                    onClick={() => toggle(x)}
                    className="chip"
                  >
                    {x.icon && <span aria-hidden="true">{x.icon} </span>}
                    {x.name}
                  </button>
                ))}
              </div>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addOwn();
                }}
              >
                <input
                  value={own}
                  onChange={(e) => setOwn(e.target.value)}
                  maxLength={30}
                  aria-label="Add your own"
                  placeholder="Add your own, e.g. Guitar"
                  className="field flex-1"
                />
                <Button type="submit" variant="secondary" disabled={!own.trim()}>
                  Add
                </Button>
              </form>
              <label className="flex cursor-pointer items-start gap-3 border-t-2 border-line-2 pt-4">
                <input
                  type="checkbox"
                  checked={wantsHealth}
                  onChange={(e) => setHealth(e.target.checked)}
                  className="mt-0.5 size-5 accent-[var(--accent-edge)]"
                />
                <span>
                  <span className="font-bold">Show the Health page</span>
                  <span className="block text-sm text-muted">Track food, workouts and body weight.</span>
                </span>
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <p className="text-muted">
                The one big thing you're working towards. It stays on top with a countdown. You can leave it
                empty.
              </p>
              <TextField
                label="Goal"
                placeholder={about.focus ? `e.g. ${about.focus}` : 'e.g. Finish what I started'}
                maxLength={120}
                value={goal.title}
                onChange={(e) => setGoal({ ...goal, title: e.target.value })}
              />
              <TextField
                label="By when? (optional)"
                type="date"
                value={goal.targetDate}
                onChange={(e) => setGoal({ ...goal, targetDate: e.target.value })}
              />
              <div
                role="radiogroup"
                aria-label="Who can see your progress"
                className="space-y-2 border-t-2 border-line-2 pt-4"
              >
                <p className="font-bold">Who can see your progress?</p>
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
            </>
          )}

          {step === 3 && (
            <>
              <p className="text-muted">
                You press it to start, and friends see it next to your name. Days in a row earn you more.
              </p>
              <div role="group" aria-label="Your lock" className="grid grid-cols-4 gap-2 py-2">
                {LOCKS.filter((l) => l.days === 0).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={lock === l.id}
                    onClick={() => {
                      setLock(l.id);
                      applyLock(l.id);
                    }}
                    className={cn(
                      'rounded-2xl border-[2.5px] px-2 pt-4 pb-2 text-sm font-bold',
                      lock === l.id ? 'border-ink' : 'border-transparent hover:bg-line-2',
                    )}
                  >
                    <LockBuddy
                      lock={l.id}
                      open={false}
                      mood={lock === l.id ? 'happy' : 'ready'}
                      className="mx-auto mb-2 w-full max-w-24"
                    />
                    {l.name}
                  </button>
                ))}
              </div>
            </>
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
            <Button
              className="h-12! px-8!"
              onClick={() => {
                addOwn(); // something typed but not added yet still counts
                setStep(step + 1);
              }}
            >
              {skipping ? 'Skip' : 'Next'}
            </Button>
          ) : (
            <Button className="h-12! px-6!" loading={busy} onClick={finish}>
              Start using Lock-in
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
