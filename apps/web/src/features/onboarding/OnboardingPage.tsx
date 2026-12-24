import { useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { suggestionsFor, type About, type ProfileVisibility, type Suggestion } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { HttpError } from '../../api/client';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Logo } from '../../components/ui/Logo';
import { cn } from '../../lib/cn';
import { colorAt } from '../sections/look';
import { AboutFields, chip } from './AboutFields';

const STEPS = ['What do you do?', 'What do you want to keep up with?', 'Your main goal'] as const;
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
 * First-run setup, shown once after sign-up: three short, skippable screens about the person. Everything can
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
            {step === 0
              ? `Welcome, ${user.displayName.split(' ')[0]}. Three quick questions to make this yours.`
              : `Step ${step + 1} of ${STEPS.length}`}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{STEPS[step]}</h1>
          <ol className="mt-3 grid grid-cols-3 gap-1" aria-hidden="true">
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

          {step === 0 && <AboutFields value={about} onChange={setAbout} />}

          {step === 1 && (
            <>
              <p className="text-sm text-muted">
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
                    className={chip(picked(x.name))}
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
                  className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm"
                />
                <Button type="submit" variant="secondary" disabled={!own.trim()}>
                  Add
                </Button>
              </form>
              <label className="flex cursor-pointer items-start gap-3 border-t border-line-2 pt-4 text-sm">
                <input
                  type="checkbox"
                  checked={wantsHealth}
                  onChange={(e) => setHealth(e.target.checked)}
                  className="mt-0.5 size-4 accent-board dark:accent-gold"
                />
                <span>
                  <span className="font-medium">Show the Health page</span>
                  <span className="block text-xs text-muted">Track food, workouts and body weight.</span>
                </span>
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <p className="text-sm text-muted">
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
                className="space-y-2 border-t border-line-2 pt-4"
              >
                <p className="text-sm font-medium">Who can see your progress?</p>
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
              onClick={() => {
                addOwn(); // something typed but not added yet still counts
                setStep(step + 1);
              }}
            >
              {skipping ? 'Skip' : 'Next'}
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
