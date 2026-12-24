import { useEffect, useState } from 'react';
import { LOCKS } from '@lockin/shared';
import { confetti } from '../celebrate/confetti';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { LockBuddy } from './LockBuddy';
import { useLocks } from './useLocks';

/** The best streak this browser has already told this person about. */
const seen = {
  key: (userId: string) => `lockin-best-${userId}`,
  get(userId: string) {
    const v = localStorage.getItem(this.key(userId));
    return v === null ? null : Number(v);
  },
  set: (userId: string, best: number) => localStorage.setItem(`lockin-best-${userId}`, String(best)),
};

/** Says so when a streak has just earned a new lock, once, and offers to put it on. */
export function EarnedLock({ userId }: { userId: string }) {
  const { best, loaded, choose } = useLocks();
  const [told, setTold] = useState(() => seen.get(userId));
  // The first visit on a browser only takes note, so locks earned long ago are not announced again.
  const lock =
    loaded && told !== null ? [...LOCKS].reverse().find((l) => l.days > told && l.days <= best) : undefined;

  useEffect(() => {
    if (loaded && told === null) seen.set(userId, best);
  }, [loaded, told, best, userId]);
  const earned = lock?.id;
  useEffect(() => {
    if (earned) confetti(160);
  }, [earned]);

  if (!lock) return null;
  const close = () => {
    seen.set(userId, best);
    setTold(best);
  };
  return (
    <Sheet title="You earned a new lock" onClose={close}>
      <div className="text-center">
        <LockBuddy lock={lock.id} open={false} mood="happy" className="mx-auto w-48" />
        <p className="display mt-5 text-3xl">{lock.name}</p>
        <p className="mt-1 text-muted">{lock.days} days in a row. It stays yours, even if the streak ends.</p>
        <div className="mt-6 grid gap-3">
          <Button
            className="h-12!"
            onClick={() => {
              choose(lock.id);
              close();
            }}
          >
            Use {lock.name}
          </Button>
          <Button variant="ghost" onClick={close}>
            Keep mine
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
