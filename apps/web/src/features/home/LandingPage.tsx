import { Link } from 'react-router-dom';
import { LOCKS, type LockId } from '@lockin/shared';
import { LockBuddy, LockFace } from '../../components/lock/LockBuddy';
import { Icon } from '../../components/ui/Icon';
import { Logo } from '../../components/ui/Logo';
import { cn } from '../../lib/cn';
import { LiveDemo } from './LiveDemo';

/* The public front page (signed-out visitors). Search/social tags live in index.html. */

const big = 'push inline-flex h-14 items-center rounded-2xl px-7 text-lg font-extrabold';
const wrap = 'mx-auto max-w-6xl px-5 sm:px-8';
const h2 = 'display text-3xl leading-[1.1] text-balance sm:text-[2.75rem]';

const TYPED = 'Maths 60, Physics notes 45, Mock test 2pm 2h, Evening walk 30';
const PLAN: Array<[string, string, boolean]> = [
  ['Maths', '1 h', true],
  ['Physics notes', '45 min', true],
  ['Mock test at 2:00 pm', '2 h', false],
  ['Evening walk', '30 min', false],
];

/** Sample people, first place in the middle. */
const PODIUM: Array<{ name: string; lock: LockId; days: number; place: number; step: string }> = [
  { name: 'Kabir', lock: 'lava', days: 11, place: 2, step: 'h-24 bg-paper' },
  { name: 'Meera', lock: 'galaxy', days: 19, place: 1, step: 'h-34 bg-ink text-paper' },
  { name: 'You', lock: 'tiger', days: 4, place: 3, step: 'h-19 bg-paper' },
];

export function LandingPage() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-paper">
      <header className={cn(wrap, 'flex items-center justify-between py-5')}>
        <Logo />
        <nav aria-label="Account" className="flex items-center gap-2 font-bold">
          <Link to="/login" className="rounded-xl px-4 py-2.5 hover:bg-line-2">
            Sign in
          </Link>
          <Link
            to="/signup"
            className="push hidden rounded-xl border-2 border-line bg-surface px-4 py-2 sm:block"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main id="main">
        <section
          className={cn(
            wrap,
            'grid items-center gap-12 pt-6 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-12 lg:pb-28',
          )}
        >
          <div>
            <h1 className="text-[clamp(2.6rem,11vw,4.75rem)] leading-[0.98]">
              Press the lock. <br />
              Do the work. <br />
              Come back tomorrow.
            </h1>
            <p className="mt-6 max-w-lg text-xl text-muted">
              Lock-in plans your day in one line, keeps you on one thing at a time, and shows your friends
              that you turned up.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link
                to="/signup"
                className={cn(big, 'bg-accent text-on-accent [--push-edge:var(--accent-edge)]')}
              >
                Create your free account
              </Link>
              <Link to="/login" className="textlink">
                I already have one
              </Link>
            </div>
          </div>
          <LiveDemo />
        </section>

        <section className="bg-surface py-20 sm:py-28">
          <div className={cn(wrap, 'grid items-center gap-12 lg:grid-cols-2 lg:gap-20')}>
            <div>
              <h2 className={h2}>Plan the day like you'd text it</h2>
              <p className="mt-4 max-w-md text-lg text-muted">
                Type what you want to do and how long it takes. Tomorrow, take the same plan again in one
                press, or keep it as one of your own kinds of day.
              </p>
            </div>
            <div aria-hidden="true" className="space-y-3">
              <p className="rounded-3xl rounded-bl-lg bg-accent p-5 text-lg font-bold text-on-accent">
                {TYPED}
              </p>
              <ul className="divide-y-2 divide-line-2 rounded-3xl bg-paper px-5">
                {PLAN.map(([title, time, done]) => (
                  <li key={title} className="flex items-center gap-3 py-3.5">
                    <span className={cn('flex-1 text-lg font-bold', done && 'text-muted line-through')}>
                      {title}
                    </span>
                    <span className="text-muted">{time}</span>
                    <span
                      className={cn(
                        'grid size-8 place-items-center rounded-full border-3',
                        done ? 'border-good bg-good text-surface' : 'border-line text-transparent',
                      )}
                    >
                      <Icon name="check" className="size-4.5" strokeWidth={3.8} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="py-20 sm:py-28">
          <div className={wrap}>
            <h2 className={h2}>Turn up, and your lock changes</h2>
            <p className="mt-4 max-w-xl text-lg text-muted">
              Every day you finish enough of your plan is a locked day. Days in a row earn new locks, and they
              stay yours. Miss one day in a week and nothing is lost.
            </p>
            <ul className="mt-12 grid grid-cols-3 gap-x-4 gap-y-10 sm:grid-cols-6">
              {LOCKS.filter((l) => l.days > 0).map((l) => (
                <li key={l.id} className="text-center">
                  <LockBuddy lock={l.id} open={false} className="mx-auto w-full max-w-28" />
                  <p className="mt-3 text-lg font-extrabold">{l.name}</p>
                  <p className="text-muted">{l.days} days</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-surface py-20 sm:py-28">
          <div className={cn(wrap, 'grid items-center gap-12 lg:grid-cols-2 lg:gap-20')}>
            <ol aria-label="Sample leaderboard" className="mx-auto flex w-full max-w-md items-end gap-3">
              {PODIUM.map((p) => (
                <li key={p.name} className="flex-1 text-center">
                  <LockBuddy lock={p.lock} open={false} className="mx-auto w-3/4" />
                  <p className="mt-2 text-lg font-extrabold">{p.name}</p>
                  <div className={cn('mt-2 grid content-center rounded-3xl', p.step)}>
                    <span className="display text-3xl leading-none">{p.place}</span>
                    <span className="mt-1 text-sm font-semibold opacity-80">{p.days} in a row</span>
                  </div>
                </li>
              ))}
            </ol>
            <div className="order-first lg:order-none">
              <h2 className={h2}>Climb with friends, your country, or everyone</h2>
              <p className="mt-4 max-w-md text-lg text-muted">
                The board rewards turning up, so one lucky day can't win it. You choose who sees your
                progress: everyone, only friends, or nobody.
              </p>
            </div>
          </div>
        </section>
      </main>

      <section className="bg-accent px-5 pt-16 pb-20 text-center text-on-accent sm:pt-20 sm:pb-28">
        <LockFace mood="happy" className="mx-auto w-40 sm:w-52" />
        <h2 className="display mt-6 text-4xl sm:text-6xl">Ready to lock in?</h2>
        <p className="mx-auto mt-3 max-w-md text-lg">
          For exams, work, sport or a hobby. You say what you do, and it sets itself up around that.
        </p>
        <Link to="/signup" className={cn(big, 'mt-8 bg-[#101418] text-white [--push-edge:#3b4450]')}>
          Get started free
        </Link>
      </section>

      <footer
        className={cn(wrap, 'flex flex-wrap items-center justify-between gap-4 py-8 text-[15px] text-muted')}
      >
        <Logo />
        <span>Free, with no ads. Your health data is never shared.</span>
      </footer>
    </div>
  );
}
