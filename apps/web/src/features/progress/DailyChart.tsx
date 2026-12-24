import type { DayStatDto } from '@lockin/shared';
import { Bars } from '../../components/ui/Charts';
import { shortDate, weekdayShort } from '../../lib/dates';

/** The last weeks as columns: a day that reached the line has the colour of your lock. */
export function DailyChart({
  days,
  line,
  today,
}: {
  days: readonly DayStatDto[];
  line: number;
  today: string;
}) {
  return (
    <Bars
      label="Score of each day"
      max={100}
      line={line}
      unit="%"
      items={days.map((d) => ({
        id: d.date,
        label: shortDate(d.date),
        value: d.score,
        title: `${weekdayShort(d.date)} ${shortDate(d.date)}`,
        text:
          d.score == null
            ? 'No plan'
            : `${d.score}%, ${d.done} of ${d.total} done${d.missed ? `, ${d.missed} missed` : ''}`,
        strong: d.score != null && d.score >= line,
        to: d.date === today ? '/today' : `/today?date=${d.date}`,
      }))}
    />
  );
}
