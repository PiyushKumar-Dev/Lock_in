import type { ReactNode } from 'react';
import { useWide } from '../../lib/useWide';
import { LinkSegments } from '../ui/Choice';
import { useNav } from './useNav';

/**
 * On phones, the pages of one group next to each other (the side menu already lists them on bigger screens).
 * `children` sit at the end of the row, for the arrows of the week and the month.
 */
function Tabs({
  group,
  label,
  from,
  children,
}: {
  group: 'day' | 'people';
  label: string;
  from: number;
  children?: ReactNode;
}) {
  const wide = useWide();
  const items = useNav().group(group).slice(from);
  if (wide || (items.length < 2 && !children)) return null;
  return (
    <div className="mb-5 flex items-center justify-end gap-2">
      {items.length > 1 && <LinkSegments label={label} items={items} className="flex-1" />}
      {children}
    </div>
  );
}

/** Week, Month and Tasks. */
export const DayTabs = ({ children }: { children?: ReactNode }) => (
  <Tabs group="day" label="Week, month and tasks" from={1}>
    {children}
  </Tabs>
);
/** Friends, Leaderboard and Groups. */
export const PeopleTabs = () => <Tabs group="people" label="Friends pages" from={0} />;
