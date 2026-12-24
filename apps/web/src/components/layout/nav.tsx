import type { ReactNode } from 'react';
import type { HideablePage } from '@lockin/shared';

const icon = (d: string): ReactNode => (
  <svg
    viewBox="0 0 24 24"
    className="size-5.5 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

export interface NavItem {
  to: string;
  /** Set on pages a person can take out of their menu (Settings → Menu & categories). */
  page?: HideablePage;
  label: string;
  icon: ReactNode;
  /**
   * Pages that belong together. The menu shows the first page of each group; the others appear under it while
   * you are in the group. `mine` sits with the person's own categories, `account` behind their picture.
   */
  group: 'day' | 'progress' | 'people' | 'mine' | 'account';
}

/** The app's own pages. Each person's categories are a separate list (useCategories, inSidebar). */
export const NAV: NavItem[] = [
  {
    to: '/today',
    label: 'Today',
    icon: icon('M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'),
    group: 'day',
  },
  { to: '/week', page: 'week', label: 'Week', icon: icon('M3 6h18M3 12h18M3 18h18'), group: 'day' },
  {
    to: '/month',
    page: 'month',
    label: 'Month',
    icon: icon('M3 5h18v16H3zM3 10h18M8 3v4M16 3v4'),
    group: 'day',
  },
  {
    to: '/tasks',
    page: 'tasks',
    label: 'Tasks',
    icon: icon('m9 11 3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9'),
    group: 'day',
  },
  {
    to: '/progress',
    page: 'progress',
    label: 'Progress',
    icon: icon('M5 20v-8M12 20V4M19 20v-5'),
    group: 'progress',
  },
  {
    to: '/health',
    page: 'health',
    label: 'Health',
    group: 'mine',
    icon: icon(
      'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z',
    ),
  },
  {
    to: '/friends',
    page: 'friends',
    label: 'Friends',
    group: 'people',
    icon: icon(
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    ),
  },
  {
    to: '/leaderboard',
    page: 'leaderboard',
    label: 'Leaderboard',
    group: 'people',
    icon: icon('M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3'),
  },
  {
    to: '/groups',
    page: 'groups',
    label: 'Groups',
    group: 'people',
    icon: icon(
      'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0M19 8a3 3 0 0 1 0 6M5 8a3 3 0 0 0 0 6',
    ),
  },
  {
    to: '/settings',
    label: 'Settings',
    group: 'account',
    icon: icon(
      'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
    ),
  },
];
