import type { PrivacySettings } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { SharingChoice } from '../../components/social/SharingChoice';
import { cn } from '../../lib/cn';
import { Card } from './Card';
import { useUpdateMe } from './useMe';

const TOGGLES: Array<[keyof Omit<PrivacySettings, 'profile'>, string]> = [
  ['showDayScore', "Today's day score"],
  ['showStreak', 'Your streak'],
  ['showWeekScore', 'Your week score'],
  ['showHeatmap', 'Your daily history (year heatmap and weekly or monthly report)'],
  ['showAbout', "What you're working on"],
  ['showMainGoal', 'Your main goal'],
  ['shareDayPlan', 'Your day plan for friends (block titles, not notes)'],
];

export function PrivacyPanel() {
  const { user } = useAuth();
  const save = useUpdateMe(accountApi.patchPrivacy, { success: 'Privacy saved' });
  if (!user) return null;
  const p = user.privacy;

  return (
    <div className="space-y-6">
      <Card title="Who can see your progress">
        <SharingChoice />
      </Card>
      <Card
        title="What they can see"
        intro="Your health data (meals, workouts, body), notes and tasks are never shared."
      >
        <ul className="divide-y divide-line-2">
          {TOGGLES.map(([key, label]) => (
            <li key={key} className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm">{label}</span>
              <button
                role="switch"
                aria-checked={p[key]}
                aria-label={label}
                onClick={() => save.mutate({ [key]: !p[key] })}
                className={cn(
                  'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                  p[key] ? 'bg-board-3 dark:bg-gold' : 'bg-line',
                )}
              >
                <span
                  className={cn(
                    'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform',
                    p[key] && 'translate-x-5',
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
