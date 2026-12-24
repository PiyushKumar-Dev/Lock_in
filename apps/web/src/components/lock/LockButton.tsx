import { useState, type MouseEvent } from 'react';
import { cn } from '../../lib/cn';
import { LockBuddy, type Mood } from './LockBuddy';

/** The big lock you press. It nudges when you point at it, and shuts under your finger. */
export function LockButton({
  label,
  name,
  mood = 'ready',
  open = true,
  onClick,
  className,
}: {
  /** The word on the lock. */
  label: string;
  /** What pressing it does, for screen readers. */
  name: string;
  mood?: Mood;
  open?: boolean;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}) {
  const [down, setDown] = useState(false);
  return (
    <button
      type="button"
      aria-label={name}
      onClick={onClick}
      onPointerDown={() => setDown(true)}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      className={cn(
        'group mx-auto block w-full max-w-64 rounded-[3rem] pt-14 lg:max-w-80 lg:pt-18',
        className,
      )}
    >
      <LockBuddy
        mood={mood}
        open={open && !down}
        pressed={down}
        label={label}
        className={cn('w-full', open && 'group-hover:animate-[lock-nudge_420ms_ease-in-out]')}
      />
    </button>
  );
}
