import { useSyncExternalStore } from 'react';
import { DEFAULT_LOCK, LOCK_IDS, type LockId } from '@lockin/shared';

/*
 * The colour of your lock is also the colour of every main button. Which locks exist and what earns them is in
 * packages/shared/src/locks.ts; the colours are in styles/index.css under [data-lock='…'], so one attribute on
 * <html> repaints the whole app.
 */
const listeners = new Set<() => void>();

const current = (): LockId => {
  const v = document.documentElement.dataset.lock as LockId | undefined;
  return v && LOCK_IDS.includes(v) ? v : DEFAULT_LOCK;
};

/** Shows the app in this lock's colours. Saving the choice is the caller's job (settings.lock). */
export function applyLock(id: LockId = DEFAULT_LOCK) {
  if (current() === id && document.documentElement.dataset.lock) return;
  document.documentElement.dataset.lock = id;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useLock = () => useSyncExternalStore(subscribe, current, () => DEFAULT_LOCK);
