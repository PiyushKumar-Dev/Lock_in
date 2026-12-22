// Reference copy of the scoring logic from the original Personal_Tracker.html (logic only, no data).
// Used by scoring.test.ts to prove the TypeScript port gives identical results.
const hm2m = (t) => {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  return isNaN(h) ? null : h * 60 + (m || 0);
};
const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
const bstat = (b) => b.status || (b.done ? 'done' : '');

export function blockCredit(b, x) {
  const st = bstat(b);
  if (st === 'done') {
    const P = num(b.planned);
    return x && x.lateLost && P ? Math.max(0, (P - x.lateLost) / P) : 1;
  }
  if (st !== 'partial') return 0;
  const P = num(b.planned),
    A = num(b.actual);
  return P && A != null ? Math.max(0, Math.min(1, A / P)) : 0.5;
}

export function schedule(blocks, dayStart) {
  const out = [];
  let prev = null;
  const ds = hm2m(dayStart) ?? 390;
  for (const b of blocks) {
    const dur = Math.max(0, num(b.actual) ?? num(b.planned) ?? 0);
    const fx = hm2m(b.fixed);
    let plan;
    if (fx != null) {
      plan = fx;
      if (prev != null) while (plan < prev - 720) plan += 1440;
    } else plan = prev == null ? ds : prev;
    const gap = prev == null ? 0 : plan - prev;
    let sa = hm2m(b.started),
      start = plan,
      late = 0;
    if (sa != null) {
      while (sa < plan - 720) sa += 1440;
      while (sa > plan + 720) sa -= 1440;
      start = sa;
      late = Math.max(0, sa - plan);
    }
    const st = bstat(b),
      P = num(b.planned),
      A = num(b.actual);
    const short = P != null && A != null ? P - A : 0,
      lateLost = st === 'done' ? Math.min(late, Math.max(0, short)) : 0;
    const saved = st === 'done' && A != null && P != null ? short - lateLost : null;
    const lost =
      st === 'missed' ? P || 0 : st === 'partial' && P != null ? Math.max(0, P - (A ?? P / 2)) : lateLost;
    out.push({ start, plan, late, lateLost, end: start + dur, gap, saved, lost, dur, st });
    prev = start + dur;
  }
  return out;
}

const MISS_PENALTY = 0.5;
export const scorePct = (credit, missed, total) =>
  total ? Math.max(0, Math.round(((credit - MISS_PENALTY * missed) / total) * 100)) : null;

export function dayScore(blocks, tasks, dayStart) {
  const b = blocks,
    t = tasks;
  const total = b.length + t.length;
  const missed = b.filter((x) => bstat(x) === 'missed').length + t.filter((x) => !x.done && x.missed).length;
  const bs = schedule(b, dayStart),
    credit = b.reduce((a, x, i) => a + blockCredit(x, bs[i]), 0) + t.filter((x) => x.done).length;
  return { missed, credit, total, pct: scorePct(credit, missed, total) };
}
