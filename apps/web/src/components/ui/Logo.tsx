/** The mark: a small lock with eyes, in the colour of the lock this person chose. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M10 16V10a6 6 0 0 1 12 0v6"
        fill="none"
        stroke="var(--steel)"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <rect x="3" y="14" width="26" height="16.5" rx="5.5" fill="var(--accent-edge)" />
      <rect x="3" y="12.5" width="26" height="16" rx="5.5" fill="var(--accent)" />
      <ellipse cx="11.6" cy="19.6" rx="1.8" ry="2.4" fill="var(--on-accent)" />
      <ellipse cx="20.4" cy="19.6" rx="1.8" ry="2.4" fill="var(--on-accent)" />
      <path
        d="M13.8 23.4q2.2 1.9 4.4 0"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ withText = true }: { withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      {withText && <span className="display text-xl">Lock-in</span>}
    </span>
  );
}
