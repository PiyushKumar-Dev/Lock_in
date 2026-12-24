import { Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { PageHeader } from '../../components/layout/PageHeader';
import { LinkSegments } from '../../components/ui/Choice';
import { DayPicker } from '../../components/ui/DayPicker';
import { todayFor } from '../../lib/dates';
import { useDateParam } from '../../lib/useDateParam';

/** Health: food and workouts of one day. Private to you; never shown to friends, groups or feeds. */
export function HealthLayout() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const [date, setDate] = useDateParam(today);
  const q = date === today ? '' : `?date=${date}`;
  return (
    <>
      <PageHeader title="Health" sub="Only you can see this page." />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <LinkSegments
          label="Health sections"
          items={[
            { to: `nutrition${q}`, label: 'Food' },
            { to: `workouts${q}`, label: 'Workouts' },
          ]}
          className="w-full sm:w-72"
        />
        <DayPicker date={date} today={today} onChange={setDate} />
      </div>
      <Outlet />
    </>
  );
}
