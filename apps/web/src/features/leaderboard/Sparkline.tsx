/**
 * A tiny 7-day line of day scores (0–100), oldest on the left. Days with no score leave a gap
 * instead of being drawn as 0. One series, so no legend: the row it sits in names the person,
 * and the label below reads the values out for screen readers and on hover.
 */
export function Sparkline({ values, label }: { values: Array<number | null>; label: string }) {
  const W = 72;
  const H = 24;
  const pad = 2;
  const step = values.length > 1 ? (W - pad * 2) / (values.length - 1) : 0;
  const pt = (v: number, i: number) => [pad + i * step, H - pad - (v / 100) * (H - pad * 2)] as const;
  // Split into runs of consecutive known values so gaps stay gaps.
  const runs: Array<Array<readonly [number, number]>> = [];
  let run: Array<readonly [number, number]> = [];
  values.forEach((v, i) => {
    if (v == null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(pt(v, i));
  });
  if (run.length) runs.push(run);
  const lastIdx = values.findLastIndex((v) => v != null);
  const text = `${label}: ${values.map((v) => (v == null ? 'no score' : `${v}%`)).join(', ')}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={text} className="shrink-0">
      <title>{text}</title>
      <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="var(--line)" strokeWidth="1" />
      {runs.map((r, i) =>
        r.length === 1 ? (
          <circle key={i} cx={r[0]![0]} cy={r[0]![1]} r="1.5" fill="var(--accent-edge)" />
        ) : (
          <polyline
            key={i}
            points={r.map(([x, y]) => `${x},${y}`).join(' ')}
            fill="none"
            stroke="var(--accent-edge)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ),
      )}
      {lastIdx >= 0 && (
        <circle
          cx={pt(values[lastIdx]!, lastIdx)[0]}
          cy={pt(values[lastIdx]!, lastIdx)[1]}
          r="2.5"
          fill="var(--accent-edge)"
          stroke="var(--surface)"
          strokeWidth="1.5"
        />
      )}
    </svg>
  );
}
