import { useSearchParams } from 'react-router-dom';
import { ymd } from '@lockin/shared';

/** The day in the address (?date=), which is today when there is none. */
export function useDateParam(today: string) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('date');
  const date = raw && ymd.safeParse(raw).success ? raw : today;
  const setDate = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true });
  return [date, setDate] as const;
}
