import { useState } from 'react';
import { ScoreLock } from '../../components/ui/ScoreLock';
import { confetti } from '../../components/celebrate/confetti';
import { cn } from '../../lib/cn';

const DEMO = [
  { time: '7:00', title: 'Morning revision', len: '1 h 30 min' },
  { time: '9:00', title: 'Lecture notes', len: '1 h' },
  { time: '10:30', title: 'Problem set', len: '2 h' },
  { time: '14:00', title: 'Project work', len: '1 h 30 min' },
];

/** The hero's working miniature of the Today page: tick the sample blocks and the lock closes at 100%. */
export function LiveDemo() {
  const [done, setDone] = useState([true, true, false, false]);
  const count = done.filter(Boolean).length;
  const score = Math.round((count / DEMO.length) * 100);
  const toggle = (i: number) => {
    const next = done.map((d, j) => (j === i ? !d : d));
    setDone(next);
    if (next.every(Boolean)) confetti();
  };
  return (
    <section aria-label="Try it: finish a sample day" className="[--lock-body:var(--accent)]">
      <ScoreLock score={score} className="mx-auto w-44 sm:w-60" />
      <p aria-live="polite" className="mt-4 text-center font-medium text-white/90">
        {score === 100 ? 'Locked in. That is the whole day done.' : 'Finish the day to close the lock.'}
      </p>
      <ul className="mt-5 space-y-2">
        {DEMO.map((b, i) => (
          <li key={b.title}>
            <button
              type="button"
              aria-pressed={done[i]}
              onClick={() => toggle(i)}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-[background-color,color,scale] active:scale-[0.99]',
                done[i] ? 'bg-white/10 text-white/80' : 'bg-white text-[#17123a] hover:bg-white/90',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-full border-2',
                  done[i]
                    ? 'border-accent-edge bg-accent text-on-accent'
                    : 'border-[#17123a]/50 text-transparent',
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                >
                  <path d="M5 13l4.5 4.5L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="w-11 shrink-0 text-sm">{b.time}</span>
              <span className={cn('min-w-0 flex-1 truncate font-semibold', done[i] && 'line-through')}>
                {b.title}
              </span>
              <span className="shrink-0 text-sm">{b.len}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
