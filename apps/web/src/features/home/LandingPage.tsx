import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/ui/Logo';

/* The public front page (signed-out visitors). Search/social tags live in index.html. */

const cta =
  'inline-flex items-center rounded-lg bg-gold px-5 py-3 font-semibold text-board hover:brightness-110';

/** A miniature, static picture of the Today page's blocks: no real data, just shapes. */
function MiniDay() {
  const rows: Array<[string, string, string, 'done' | 'now' | 'todo']> = [
    ['07:00', 'Morning revision', '1h 30m', 'done'],
    ['09:00', 'Lecture notes', '1h', 'done'],
    ['10:30', 'Problem set', '2h', 'now'],
    ['14:00', 'Project work', '1h 30m', 'todo'],
  ];
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-2xl backdrop-blur">
      <div className="mb-3 flex items-center justify-between text-xs text-white/60">
        <span>Today</span>
        <span className="rounded-md bg-gold/20 px-2 py-0.5 font-semibold text-gold">Score 82%</span>
      </div>
      <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-white/10">
        <span className="w-[22%] bg-[#3f8f6a]" />
        <span className="w-[2px]" />
        <span className="w-[14%] bg-[#3f8f6a]" />
        <span className="w-[2px]" />
        <span className="w-[28%] bg-gold" />
      </div>
      <ul className="space-y-2">
        {rows.map(([t, title, len, s]) => (
          <li key={t} className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2 text-sm">
            <span className="w-11 text-white/50 tabular-nums">{t}</span>
            <span className="flex-1 truncate">{title}</span>
            <span className="text-xs text-white/50">{len}</span>
            <span
              className={
                s === 'done'
                  ? 'rounded-md bg-[#3f8f6a] px-2 py-0.5 text-xs font-semibold'
                  : s === 'now'
                    ? 'rounded-md bg-gold px-2 py-0.5 text-xs font-semibold text-board'
                    : 'rounded-md border border-white/20 px-2 py-0.5 text-xs text-white/60'
              }
            >
              {s === 'done' ? 'Done' : s === 'now' ? 'Now' : 'Later'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Feature({
  kicker,
  title,
  children,
  art,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
  art: ReactNode;
}) {
  return (
    <section className="grid items-center gap-10 md:grid-cols-2">
      <div>
        <p className="text-sm font-semibold tracking-widest text-board-3 uppercase dark:text-gold">
          {kicker}
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h2>
        <div className="mt-4 space-y-3 text-muted">{children}</div>
      </div>
      <div aria-hidden="true">{art}</div>
    </section>
  );
}

const card = 'rounded-2xl border border-line bg-surface p-5 shadow-sm';

export function LandingPage() {
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <div className="bg-board text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Logo />
          <nav aria-label="Account" className="flex gap-2 text-sm font-semibold">
            <Link to="/login" className="rounded-lg px-4 py-2 hover:bg-white/10">
              Sign in
            </Link>
            <Link to="/signup" className="rounded-lg bg-gold px-4 py-2 text-board hover:brightness-110">
              Get started
            </Link>
          </nav>
        </header>
        <main
          id="main"
          className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-24 md:grid-cols-[1.1fr_1fr] md:pt-20"
        >
          <div>
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight sm:text-6xl">
              Plan the day.
              <br />
              Do the work.
              <br />
              <span className="text-gold">Stay consistent.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/75">
              Lock-in turns your day into time blocks, scores how it really went, and lets you keep each other
              honest with friends, groups and fair leaderboards.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/signup" className={cta}>
                Create your free account
              </Link>
              <Link to="/login" className="font-medium text-white/80 underline-offset-4 hover:underline">
                I already have one
              </Link>
            </div>
            <p className="mt-6 text-sm text-white/50">
              Free. No ads. Your health data and notes are never shared.
            </p>
          </div>
          <div aria-hidden="true" className="md:pl-6">
            <MiniDay />
          </div>
        </main>
      </div>

      <div className="mx-auto max-w-6xl space-y-24 px-6 py-24">
        <Feature
          kicker="Plan"
          title="Your day as a timeline, not a to-do pile"
          art={
            <div className={card}>
              <p className="mb-3 text-sm font-semibold">Start from a template</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {['Library day', 'Work day', 'Exam day', 'Sunday reset'].map((t) => (
                  <span key={t} className="rounded-lg border border-line px-3 py-2">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          }
        >
          <p>
            Lay out blocks with real times and lengths. Drag to reorder, save a good day as a template, copy
            yesterday.
          </p>
          <p>Add tasks for the day, week or month, and set one main goal with a countdown.</p>
        </Feature>

        <Feature
          kicker="Track"
          title="An honest score for every day"
          art={
            <div className={card}>
              <div className="flex items-end gap-1.5" style={{ height: 120 }}>
                {[62, 80, 45, 92, 100, 74, 88].map((v, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-t-[4px] bg-[var(--chart-bar)]"
                    style={{ height: `${v}%`, opacity: i === 4 ? 1 : 0.75 }}
                  />
                ))}
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                  <span key={i} className="flex-1 text-center">
                    {d}
                  </span>
                ))}
              </div>
              <p className="mt-4 text-sm">
                <span className="font-semibold">🔥 12-day streak</span>{' '}
                <span className="text-muted">· best 21</span>
              </p>
            </div>
          }
        >
          <p>
            Mark blocks done, partly done or missed. Starting late costs a little; skipping costs more. Week,
            month and year views show where your time actually went.
          </p>
          <p>Log meals, water, workouts and any daily number you care about. That part stays private.</p>
        </Feature>

        <Feature
          kicker="Compete"
          title="Leaderboards that reward showing up"
          art={
            <div className={card}>
              <ul className="divide-y divide-line-2 text-sm">
                {[
                  ['🥇', 'Meera', '91.4'],
                  ['🥈', 'You', '88.0'],
                  ['🥉', 'Kabir', '84.7'],
                  ['4', 'Asha', '79.2'],
                ].map(([r, n, s]) => (
                  <li
                    key={n}
                    className={`flex items-center gap-3 py-2.5 ${n === 'You' ? 'font-semibold' : ''}`}
                  >
                    <span className="w-6 text-center">{r}</span>
                    <span className="flex-1">{n}</span>
                    <span className="tabular-nums">{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          }
        >
          <p>
            Add friends, start a study group with an invite link, and see who stayed consistent this week. The
            score mixes how well your days went with how many days you showed up, so one lucky day can't top
            the board.
          </p>
          <p>Cheer each other on with 👏 🔥 💪. You choose exactly what others can see.</p>
        </Feature>
      </div>

      <section className="bg-board px-6 py-20 text-center text-white">
        <h2 className="text-3xl font-semibold tracking-tight">Ready to lock in?</h2>
        <p className="mx-auto mt-3 max-w-md text-white/70">It takes a minute to set up your first day.</p>
        <Link to="/signup" className={`${cta} mt-8`}>
          Get started free
        </Link>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted">
        <Logo />
        <span>Made for people who want their days to count.</span>
      </footer>
    </div>
  );
}
