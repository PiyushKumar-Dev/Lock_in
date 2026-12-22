export function Logo({ withText = true }: { withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0E3B2E" />
        <path
          d="M11 14v-3a5 5 0 0 1 10 0v3"
          fill="none"
          stroke="#C9A227"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="8" y="14" width="16" height="11" rx="2.5" fill="#C9A227" />
        <circle cx="16" cy="19.5" r="1.8" fill="#0E3B2E" />
      </svg>
      {withText && <span className="text-lg">Lock-in</span>}
    </span>
  );
}
