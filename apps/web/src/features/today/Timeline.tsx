import type { BlockDto, BlockTiming, CategoryDto } from '@lockin/shared';
import { clock } from '../../lib/dates';

const W = 1000;
const H = 92;
const T = 14;
const B = 60;

export function Timeline({
  blocks,
  timings,
  categories,
  nowMin,
  onSelect,
}: {
  blocks: BlockDto[];
  timings: BlockTiming[];
  categories: Map<string, CategoryDto>;
  nowMin: number | null;
  onSelect: (id: string) => void;
}) {
  const live = timings.filter((x) => x.end > x.start);
  if (!live.length) {
    return (
      <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">
        Give your blocks some minutes and the day shows up here as a timeline.
      </p>
    );
  }
  let t0 = Math.floor(Math.min(...live.map((x) => x.start)) / 60) * 60;
  let t1 = Math.ceil(Math.max(...live.map((x) => x.end)) / 60) * 60;
  if (t1 - t0 < 240) t1 = t0 + 240;
  if (t0 === t1) t0 -= 60;
  const X = (m: number) => ((m - t0) / (t1 - t0)) * W;
  const step = t1 - t0 > 16 * 60 ? 120 : 60;
  const ticks: number[] = [];
  for (let m = Math.ceil(t0 / step) * step; m <= t1; m += step) ticks.push(m);

  const nowX = nowMin != null && nowMin >= t0 && nowMin <= t1 ? X(nowMin) / W : 0;
  return (
    // On a phone the day is wider than the screen: it scrolls sideways and opens at the current time.
    <div
      className="overflow-x-auto"
      ref={(el) => {
        if (!el || el.dataset.placed || el.scrollWidth <= el.clientWidth) return;
        el.dataset.placed = '1';
        el.scrollLeft = nowX * el.scrollWidth - el.clientWidth / 2;
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[820px]"
        role="img"
        aria-label={`Timeline from ${clock(t0)} to ${clock(t1)}`}
      >
        {ticks.map((m) => (
          <g key={m}>
            <line x1={X(m)} x2={X(m)} y1={T - 6} y2={B + 6} className="stroke-line" strokeWidth={1} />
            <text
              x={X(m)}
              y={H - 6}
              textAnchor={m === t0 ? 'start' : m >= t1 ? 'end' : 'middle'}
              className="fill-muted text-[11px]"
            >
              {clock(m)}
            </text>
          </g>
        ))}
        {blocks.map((b, i) => {
          const x = timings[i]!;
          if (x.end <= x.start) return null;
          const color = (b.categoryId && categories.get(b.categoryId)?.color) || '#8f8bad';
          const x0 = X(x.start);
          const w = Math.max(1.5, X(x.end) - x0);
          const maxc = Math.floor((w - 10) / 6.6);
          const t = b.title || 'Untitled';
          const label = maxc >= 4 ? (t.length > maxc ? `${t.slice(0, maxc - 1)}…` : t) : '';
          const opacity =
            x.status === 'done' ? 1 : x.status === 'partial' ? 0.7 : x.status === 'missed' ? 0.12 : 0.45;
          return (
            <g key={b.id} className="cursor-pointer" onClick={() => onSelect(b.id)}>
              <title>{`${t}: ${clock(x.start)} to ${clock(x.end)}${x.status !== 'pending' ? ` (${x.status})` : ''}`}</title>
              <rect
                x={x0}
                y={T}
                width={w}
                height={B - T}
                rx={7}
                fill={color}
                fillOpacity={opacity}
                stroke={x.status === 'missed' ? 'var(--bad)' : 'var(--surface)'}
                strokeWidth={x.status === 'missed' ? 2 : 1}
                strokeDasharray={x.status === 'missed' ? '5 4' : undefined}
              />
              {label && (
                <text
                  x={x0 + 6}
                  y={T + 18}
                  className="text-[12px] font-medium"
                  fill={x.status === 'done' ? '#fff' : 'var(--ink)'}
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}
        {nowMin != null && nowMin >= t0 && nowMin <= t1 && (
          <g aria-hidden="true">
            <line
              x1={X(nowMin)}
              x2={X(nowMin)}
              y1={T - 8}
              y2={B + 8}
              stroke="var(--flame)"
              strokeWidth={2.5}
            />
            <path
              d={`M${X(nowMin) - 6} ${T - 13} L${X(nowMin) + 6} ${T - 13} L${X(nowMin)} ${T - 5}z`}
              fill="var(--flame)"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
