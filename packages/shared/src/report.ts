export const REPORT_PERIODS = ['week', 'month'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export interface ReportSummary {
  /** The average of the days that have a score, or null if none do. */
  average: number | null;
  activeDays: number;
  best: { date: string; score: number } | null;
}

/** Sums up a run of days. Days without a score don't drag the average down; they show up in `activeDays`. */
export function summariseReport(days: ReadonlyArray<{ date: string; score: number | null }>): ReportSummary {
  const scored = days.filter((d): d is { date: string; score: number } => d.score != null);
  if (!scored.length) return { average: null, activeDays: 0, best: null };
  return {
    average: Math.round(scored.reduce((a, d) => a + d.score, 0) / scored.length),
    activeDays: scored.length,
    best: scored.reduce((a, d) => (d.score > a.score ? d : a)),
  };
}
