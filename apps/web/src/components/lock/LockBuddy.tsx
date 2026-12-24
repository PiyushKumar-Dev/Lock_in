import { useId } from 'react';
import type { LockId } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { useLock } from './useLock';

export type Mood = 'sleepy' | 'ready' | 'focus' | 'happy' | 'shy';

/** Locks with a dark body need a light face. */
const DARK_BODY = new Set<LockId>(['lava', 'galaxy']);

/** The body's pattern, drawn inside the 260 × 164 body. The four free locks are a flat colour. */
function Pattern({ lock, id }: { lock: LockId; id: string }) {
  switch (lock) {
    case 'tiger':
      return (
        <g fill="#101418">
          <path d="M30 150q42 4 56 20q-30 2-56-4ZM30 196q34-2 52 12q-26 8-52 4ZM30 238q30-6 46 4q-20 12-46 8Z" />
          <path d="M290 150q-42 4-56 20q30 2 56-4ZM290 196q-34-2-52 12q26 8 52 4ZM290 238q-30-6-46 4q20 12 46 8Z" />
          <path d="M150 116h20q0 22-10 34q-10-12-10-34ZM112 116h16q2 14-6 24q-10-10-10-24ZM192 116h16q0 14-10 24q-8-10-6-24Z" />
        </g>
      );
    case 'lava':
      return (
        <>
          <rect x="30" y="116" width="260" height="164" fill="#33110f" />
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <g stroke="#ff5a2b" strokeWidth="9">
              <path d="M30 150l34 18l-8 30l26 22l-14 30l20 34" />
              <path d="M290 142l-38 12l10 34l-24 24l18 26l-12 42" />
              <path d="M136 116l10 16l28 2l12-18" />
            </g>
            <g stroke="#ffd257" strokeWidth="3.5">
              <path d="M30 150l34 18l-8 30l26 22l-14 30l20 34" />
              <path d="M290 142l-38 12l10 34l-24 24l18 26l-12 42" />
              <path d="M136 116l10 16l28 2l12-18" />
            </g>
          </g>
        </>
      );
    case 'galaxy':
      return (
        <>
          <defs>
            <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3b1f8f" />
              <stop offset=".55" stopColor="#241357" />
              <stop offset="1" stopColor="#7a2f93" />
            </linearGradient>
          </defs>
          <rect x="30" y="116" width="260" height="164" fill={`url(#${id}-g)`} />
          <g fill="#fff">
            <path d="M66 208l3 8l8 3l-8 3l-3 8l-3-8l-8-3l8-3ZM250 140l3 8l8 3l-8 3l-3 8l-3-8l-8-3l8-3Z" />
            <circle cx="92" cy="146" r="2.5" />
            <circle cx="160" cy="134" r="2" />
            <circle cx="262" cy="214" r="3" />
            <circle cx="238" cy="258" r="2" />
            <circle cx="84" cy="256" r="2" />
            <circle cx="52" cy="176" r="2" />
          </g>
        </>
      );
    case 'camo':
      return (
        <>
          <rect x="30" y="116" width="260" height="164" fill="#a9c26b" />
          <path
            fill="#6f8a3b"
            d="M30 116h70q14 22-14 32q-20 8-10 26q8 20-20 24q-14 2-26-6ZM196 116h60q6 20-16 26q-26 6-40-6q-8-8-4-20ZM290 176v64q-22 8-32-8q-8-14 6-26q12-8 10-18q2-10 16-12ZM92 280q-10-20 12-28q24-8 42 4q12 8 6 24Z"
          />
          <path
            fill="#44592a"
            d="M120 116h50q4 16-14 20q-28 6-36-20ZM290 116v34q-18 6-26-8q-6-12 4-26ZM30 222q24-6 32 10q6 14-10 22q-10 6-22 2ZM214 280q0-18 20-20q22 0 24 20Z"
          />
        </>
      );
    case 'diamond':
      return (
        <g>
          <rect x="30" y="116" width="260" height="164" fill="#a9eef7" />
          <path fill="#d9f9fd" d="M30 116h92l-40 56l-52-16ZM198 116h92v40l-52 16Z" />
          <path fill="#7fdbe9" d="M30 156l52 16l-22 108h-30ZM290 156l-52 16l22 108h30Z" />
          <path fill="#eefdff" d="M122 116h76l-38 30Z" />
        </g>
      );
    case 'gold':
      return (
        <>
          <defs>
            <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff1a8" />
              <stop offset=".45" stopColor="#ffd84d" />
              <stop offset="1" stopColor="#f0b21c" />
            </linearGradient>
          </defs>
          <rect x="30" y="116" width="260" height="164" fill={`url(#${id}-g)`} />
          <path fill="#fff" opacity=".5" d="M210 116h30l-70 164h-30ZM252 116h10l-70 164h-10Z" />
        </>
      );
    default:
      return null;
  }
}

function Face({ mood, color }: { mood: Mood; color: string }) {
  const line = { fill: 'none', stroke: color, strokeLinecap: 'round' as const };
  const shine = color === '#fff' ? '#101418' : '#fff';
  switch (mood) {
    case 'sleepy':
      return (
        <>
          <path d="M102 178q16 12 32 0M186 178q16 12 32 0" strokeWidth="7" {...line} />
          <ellipse cx="160" cy="197" rx="6" ry="5" fill={color} />
        </>
      );
    case 'happy':
      return (
        <>
          <path d="M102 182q16-20 32 0M186 182q16-20 32 0" strokeWidth="8" {...line} />
          <path d="M143 190h34a17 17 0 0 1-34 0Z" fill={color} />
          <path d="M151 203q9-7 18 0q-9 7-18 0" fill="#ff6b6b" />
        </>
      );
    case 'shy':
      return (
        <>
          <path d="M104 170l26 9l-26 9M216 170l-26 9l26 9" strokeWidth="7" strokeLinejoin="round" {...line} />
          <path d="M152 197q8-7 16 0" strokeWidth="6" {...line} />
        </>
      );
    case 'focus':
      return (
        <>
          <g className="origin-center animate-[lock-blink_6s_infinite] [transform-box:fill-box]">
            <ellipse cx="118" cy="178" rx="12" ry="14" fill={color} />
            <ellipse cx="202" cy="178" rx="12" ry="14" fill={color} />
            <circle cx="118" cy="183" r="4" fill={shine} />
            <circle cx="202" cy="183" r="4" fill={shine} />
          </g>
          <path d="M98 157l36 9M222 157l-36 9M150 198h20" strokeWidth="7" {...line} />
        </>
      );
    default:
      return (
        <>
          <g className="origin-center animate-[lock-blink_5s_infinite] [transform-box:fill-box]">
            <ellipse cx="118" cy="176" rx="13" ry="17" fill={color} />
            <ellipse cx="202" cy="176" rx="13" ry="17" fill={color} />
            <circle cx="123" cy="169" r="5" fill={shine} />
            <circle cx="207" cy="169" r="5" fill={shine} />
          </g>
          <path d="M148 192q12 12 24 0" strokeWidth="6" {...line} />
        </>
      );
  }
}

/** Only the face, for the timer, where the whole screen is the lock's body. */
export function LockFace({ mood, className }: { mood: Mood; className?: string }) {
  return (
    <svg viewBox="84 142 152 70" aria-hidden="true" className={className}>
      <Face mood={mood} color="#101418" />
    </svg>
  );
}

/**
 * The padlock character. The shackle hangs open until you lock in, then drops shut. It is a drawing only:
 * wrap it in a button and give that button a name when it should do something.
 */
export function LockBuddy({
  mood = 'ready',
  open = true,
  pressed = false,
  label,
  lock,
  className,
}: {
  mood?: Mood;
  open?: boolean;
  /** Pushed down onto its edge, like a key. */
  pressed?: boolean;
  label?: string;
  /** Defaults to your own lock. */
  lock?: LockId;
  className?: string;
}) {
  const id = useId();
  const mine = useLock();
  const shown = lock ?? mine;
  const color = DARK_BODY.has(shown) ? '#fff' : '#101418';
  return (
    <svg
      viewBox="0 0 320 296"
      aria-hidden="true"
      data-lock={lock}
      data-open={open}
      className={cn('overflow-visible select-none', className)}
    >
      <g
        style={{
          transform: `translateY(${open ? -40 : 0}px)`,
          transition: 'transform 380ms cubic-bezier(.3,1.7,.5,1)',
        }}
      >
        <path
          d="M96 176V92a64 64 0 0 1 128 0V122"
          fill="none"
          stroke="var(--steel)"
          strokeWidth="30"
          strokeLinecap="round"
        />
        <path
          d="M88 176V92a72 72 0 0 1 56-70"
          fill="none"
          stroke="var(--steel-hi)"
          strokeWidth="7"
          strokeLinecap="round"
        />
      </g>
      <rect x="30" y="128" width="260" height="164" rx="46" fill="var(--accent-edge)" />
      <g
        style={{ transform: `translateY(${pressed ? 10 : 0}px)`, transition: 'transform 120ms' }}
        clipPath={`url(#${id}-body)`}
      >
        <clipPath id={`${id}-body`}>
          <rect x="30" y="116" width="260" height="164" rx="46" />
        </clipPath>
        <rect x="30" y="116" width="260" height="164" fill="var(--accent)" />
        <Pattern lock={shown} id={id} />
        <path
          d="M52 160a34 34 0 0 1 30-30"
          fill="none"
          stroke="#fff"
          strokeOpacity=".55"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <Face mood={mood} color={color} />
        {label && (
          <text
            x="160"
            y="255"
            textAnchor="middle"
            className="display"
            fontSize={label.length > 9 ? 34 : 41}
            fill={color}
          >
            {label}
          </text>
        )}
      </g>
      {mood === 'sleepy' && (
        <g fill="none" stroke="var(--steel)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M262 74h20l-20 24h20" />
          <path d="M292 40h14l-14 17h14" strokeWidth="5" />
        </g>
      )}
    </svg>
  );
}
