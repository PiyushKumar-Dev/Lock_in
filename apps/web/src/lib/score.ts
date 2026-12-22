/** Text colour for a score %, judged against the user's streak threshold. */
export function scoreTone(score: number | null | undefined, streakAt = 60): string {
  if (score == null) return 'text-muted';
  if (score >= streakAt) return 'text-good';
  if (score >= streakAt / 2) return 'text-warn';
  return 'text-bad';
}

/** Step 0–4 on the one-hue sequential ramp; 0 means no plan that day. */
export function heatStep(score: number | null | undefined): 0 | 1 | 2 | 3 | 4 {
  if (score == null) return 0;
  if (score >= 85) return 4;
  if (score >= 65) return 3;
  if (score >= 40) return 2;
  return 1;
}
export const heatStyle = (score: number | null | undefined) => {
  const s = heatStep(score);
  return { background: `var(--heat-${s})`, color: s >= 3 ? `var(--heat-ink-${s})` : undefined };
};

export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
