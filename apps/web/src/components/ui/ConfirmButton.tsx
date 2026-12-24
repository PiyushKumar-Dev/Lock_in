import { useState } from 'react';
import { Button } from './Button';

/** A delete button that asks once, in place, for things that can't be undone. */
export function ConfirmButton({
  label,
  name,
  question,
  onConfirm,
}: {
  label: string;
  /** What is being deleted, for screen readers. */
  name: string;
  question: string;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button
        type="button"
        variant="ghost"
        className="text-bad"
        aria-label={`${label} ${name}`}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  return (
    <span role="group" aria-label={question} className="flex flex-wrap items-center gap-2 text-sm">
      <span>{question}</span>
      <Button type="button" variant="danger" onClick={onConfirm}>
        Yes, delete
      </Button>
      <Button type="button" variant="ghost" autoFocus onClick={() => setAsking(false)}>
        Keep
      </Button>
    </span>
  );
}
