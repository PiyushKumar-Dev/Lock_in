import { Link } from 'react-router-dom';
import { Avatar } from '../../components/social/Avatar';
import { Logo } from '../../components/ui/Logo';
import { cn } from '../../lib/cn';
import { heatStyle } from '../../lib/score';
import { LiveDemo } from './LiveDemo';

/* The public front page (signed-out visitors). Search/social tags live in index.html. */

const cta =
  'inline-flex items-center justify-center rounded-xl bg-accent px-6 py-3.5 font-semibold text-on-accent transition-[filter,scale] hover:brightness-110 active:scale-[0.98]';

/** A sample day drawn to scale: each width is the block's minutes. */
const DAY: Array<{ title: string; min: number; tone: string }> = [
  { title: 'Get ready', min: 45, tone: 'bg-white/20 text-white' },
  { title: 'Deep study', min: 120, tone: 'bg-selected text-on-selected' },
  { title: 'Break', min: 20, tone: 'bg-white/20 text-white' },
  { title: 'Practice problems', min: 105, tone: 'bg-selected text-on-selected' },
  { title: 'Lunch', min: 45, tone: 'bg-white/20 text-white' },
  { title: 'Project work', min: 120, tone: 'bg-accent text-on-accent' },
  { title: 'Workout', min: 45, tone: 'bg-white text-[#17123a]' },
  { title: 'Revision', min: 75, tone: 'bg-selected text-on-selected' },
];

const RULES: Array<[string, string, string]> = [
  ['Finished it', 'Full credit. Finish early and the minutes count as saved.', 'bg-good'],
  ['Started late', 'The late minutes are lost, even if you finish.', 'bg-warn'],
  ['Did part of it', 'Credit for the minutes you did.', 'bg-warn'],
  ['Skipped it', 'No credit, and half a block off the day.', 'bg-bad'],
];

const BOARD: Array<[string, string, number]> = [
  ['Meera', '91.4', 19],
  ['You', '88.0', 12],
  ['Kabir', '84.7', 11],
  ['Asha', '79.2', 4],
];

/** Sample scores for the calendar picture, oldest first. */
const MONTH = [
  45,
  62,
  70,
  38,
  81,
  88,
  null,
  66,
  74,
  90,
  58,
  92,
  86,
  40,
  77,
  95,
  89,
  71,
  100,
  84,
  null,
  88,
  93,
  79,
  97,
  100,
  91,
  86,
];

export function LandingPage() {
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <div className="bg-selected text-on-selected">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-6">
          <Logo />
          <nav aria-label="Account" className="flex gap-1 text-sm font-semibold sm:gap-2">
            <Link to="/login" className="rounded-xl px-4 py-2.5 hover:bg-white/10">
              Sign in
            </Link>
            <Link to="/signup" className="rounded-xl bg-white px-4 py-2.5 text-[#17123a] hover:bg-white/90">
              Get started
            </Link>
          </nav>
        </header>
        <main
          id="main"
          className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-8 pb-20 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:pt-12 lg:pb-28"
        >
          <div>
            <h1 className="text-[clamp(1.9rem,8.6vw,3.7rem)] leading-[1.05]">
              Plan the day. <br />
              Do the work. <br />
              Stay consistent.
            </h1>
            <p className="mt-6 max-w-lg text-lg text-white/85">
              Lock-in turns your day into time blocks, gives it an honest score, and puts you on a leaderboard
              with the friends who keep you going.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link to="/signup" className={cta}>
                Create your free account
              </Link>
              <Link to="/login" className="font-medium underline-offset-4 hover:underline">
                I already have one
              </Link>
            </div>
            <p className="mt-6 text-sm text-white/75">Free, with no ads. Your health data is never shared.</p>
          </div>
          <LiveDemo />
        </main>
      </div>

      <section className="bg-ink py-20 text-white sm:py-28">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <h2 className="display max-w-2xl text-3xl leading-tight text-balance sm:text-5xl">
            Your day as a timeline, not a to-do pile
          </h2>
          <p className="mt-4 max-w-xl text-white/75">
            Every block has a real start and a real length, so you can see when the day is full. Drag to
            reorder. Save a good day as your own day format and use it again tomorrow.
          </p>
        </div>
        <div aria-hidden="true" className="mx-auto mt-10 max-w-6xl overflow-x-auto px-5 sm:px-6">
          <div className="flex h-28 min-w-[56rem] gap-1 sm:h-36">
            {DAY.map((b) => (
              <div
                key={b.title}
                style={{ flexGrow: b.min, flexBasis: 0 }}
                className={cn('flex min-w-0 flex-col justify-between rounded-xl p-3', b.tone)}
              >
                <span className="text-sm leading-tight font-semibold">{b.title}</span>
                {b.min >= 45 && <span className="text-xs opacity-80">{b.min} min</span>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div>
          <h2 className="display text-3xl leading-tight text-balance sm:text-4xl">
            An honest score for every day
          </h2>
          <p className="mt-4 text-muted">
            The same four rules apply to everyone, so 80% means the same thing for you and your friends.
          </p>
          <div aria-hidden="true" className="mt-8 grid max-w-sm grid-cols-7 gap-1.5">
            {MONTH.map((v, i) => (
              <span key={i} className="aspect-square rounded-lg" style={heatStyle(v)} />
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">Four weeks at a glance. Darker days scored higher.</p>
        </div>
        <dl className="divide-y divide-line self-center">
          {RULES.map(([what, result, tone]) => (
            <div key={what} className="grid grid-cols-[auto_1fr] gap-x-4 py-5">
              <span aria-hidden="true" className={cn('mt-1.5 size-3.5 rounded-full', tone)} />
              <div>
                <dt className="text-xl font-semibold">{what}</dt>
                <dd className="mt-1 text-muted">{result}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
          <ol aria-label="Sample leaderboard" className="space-y-2">
            {BOARD.map(([name, score, streak], i) => (
              <li
                key={name}
                className={cn(
                  'flex items-center gap-4 rounded-2xl px-4 py-3',
                  name === 'You' ? 'bg-selected text-on-selected' : 'bg-paper',
                )}
              >
                <span className="display w-6 text-xl">{i + 1}</span>
                <Avatar name={name} url={null} size="sm" />
                <span className="flex-1 font-semibold">{name}</span>
                <span className="text-sm">🔥 {streak}</span>
                <span className="display w-14 text-right text-lg">{score}</span>
              </li>
            ))}
          </ol>
          <div className="order-first lg:order-none">
            <h2 className="display text-3xl leading-tight text-balance sm:text-4xl">
              Leaderboards that reward showing up
            </h2>
            <p className="mt-4 text-muted">
              Your rank mixes how well your days went with how many days you showed up, so one lucky day can't
              top the board. Add friends, or start a study group with an invite link.
            </p>
            <p className="mt-3 text-muted">You choose what others can see.</p>
          </div>
        </div>
      </section>

      <section className="bg-accent px-5 py-20 text-center text-white sm:py-28">
        <h2 className="display text-4xl sm:text-6xl">Ready to lock in?</h2>
        <p className="mx-auto mt-4 max-w-md text-white/85">It takes a minute to set up your first day.</p>
        <Link to="/signup" className={cn(cta, 'mt-8')}>
          Get started free
        </Link>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:px-6">
        <Logo />
        <span>Made for people who want their days to count.</span>
      </footer>
    </div>
  );
}
