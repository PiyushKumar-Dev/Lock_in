import { useEffect, useRef } from 'react';
import { Button } from '../ui/Button';
import { confetti } from './confetti';

/** The big "you did it" moment after pressing "Achieved it" on your main goal. */
export function GoalModal({
  title,
  company,
  onClose,
}: {
  title: string;
  company?: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    confetti(220);
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="goal-done-title"
      className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <div className="space-y-4 p-8 text-center">
        <div aria-hidden="true" className="text-6xl">
          🎯
        </div>
        <h2 id="goal-done-title" className="text-2xl font-semibold tracking-tight">
          Main goal achieved!
        </h2>
        <p className="text-lg">
          <b className="font-semibold">{title}</b>
          {company && <span className="text-muted"> · {company}</span>}
        </p>
        <p className="text-sm text-muted">
          Your friends will see it in their activity feed (if you share your main goal). Set the next one when
          you're ready.
        </p>
        <Button className="w-full" onClick={() => ref.current?.close?.() ?? onClose()}>
          Keep going
        </Button>
      </div>
    </dialog>
  );
}
