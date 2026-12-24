/*
 * Two tiny sounds made in the browser (no audio files): the click of the lock and a soft bell when time is
 * up. Off is remembered. Browsers only allow sound after a tap, and pressing the lock is that tap.
 */
const KEY = 'lockin-sound';
let ctx: AudioContext | null = null;

export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};
export const setSoundOn = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* private mode */
  }
};

function audio(): AudioContext | null {
  if (!soundOn() || typeof window === 'undefined' || !window.AudioContext) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(
  a: AudioContext,
  at: number,
  from: number,
  to: number,
  len: number,
  gain: number,
  type: OscillatorType,
) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
};

/** The shackle snapping shut. */
export function playClick() {
  buzz(25);
  const a = audio();
  if (!a) return;
  tone(a, a.currentTime, 2200, 900, 0.035, 0.16, 'square');
  tone(a, a.currentTime + 0.045, 320, 120, 0.09, 0.3, 'triangle');
}

/** Time is up. */
export function playDone() {
  buzz([90, 70, 90]);
  const a = audio();
  if (!a) return;
  [659, 880, 1175].forEach((f, i) => tone(a, a.currentTime + i * 0.16, f, f, 0.9, 0.16, 'sine'));
}
