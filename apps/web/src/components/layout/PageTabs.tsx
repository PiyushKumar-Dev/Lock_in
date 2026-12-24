import { useWide } from '../../lib/useWide';
import { LinkSegments } from '../ui/Choice';
import { useNav } from './useNav';

function Tabs({ group, label, from }: { group: 'day' | 'people'; label: string; from: number }) {
  const wide = useWide();
  const items = useNav().group(group).slice(from);
  // The side menu already shows these pages under each other.
  return wide || items.length < 2 ? null : <LinkSegments label={label} items={items} className="mb-5" />;
}

/** Week, Month and Tasks next to each other on phones. */
export const DayTabs = () => <Tabs group="day" label="Week, month and tasks" from={1} />;
/** Friends, Leaderboard and Groups next to each other on phones. */
export const PeopleTabs = () => <Tabs group="people" label="Friends pages" from={0} />;
