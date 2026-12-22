import type { PrivacySettings, ProfileVisibility } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { cn } from '../../lib/cn';
import { Card } from './Card';
import { useUpdateMe } from './useMe';

const VIS: Array<[ProfileVisibility, string, string]> = [
  ['public', 'Public', 'Anyone signed in can see your profile and you can show up on public leaderboards.'],
  ['friends', 'Friends only', 'Only people you have accepted as friends can see your profile.'],
  ['private', 'Private', 'Nobody else sees your profile or your place on leaderboards.'],
];

const TOGGLES: Array<[keyof Omit<PrivacySettings, 'profile'>, string]> = [
  ['showDayScore', "Today's day score"],
  ['showStreak', 'Your streak'],
  ['showWeekScore', 'Your week score'],
  ['showHeatmap', 'Your year heatmap'],
  ['showMainGoal', 'Your main goal'],
  ['shareDayPlan', 'Your day plan (block titles, not notes)'],
];

export function PrivacyPanel() {
  const { user } = useAuth();
  const save = useUpdateMe(accountApi.patchPrivacy, { success: 'Privacy saved' });
  if (!user) return null;
  const p = user.privacy;

  return (
    <div className="space-y-6">
      <Card title="Who can see your profile">
        <div role="radiogroup" aria-label="Profile visibility" className="space-y-2">
          {VIS.map(([value, label, help]) => (
            <label
              key={value}
              className={cn(
                'flex cursor-pointer gap-3 rounded-lg border p-3',
                p.profile === value ? 'border-board-3 bg-board-3/5 dark:border-gold' : 'border-line',
              )}
            >
              <input
                type="radio"
                name="profile"
                value={value}
                checked={p.profile === value}
                onChange={() => save.mutate({ profile: value })}
                className="mt-1 accent-board-3"
              />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted">{help}</span>
              </span>
            </label>
          ))}
        </div>
      </Card>
      <Card
        title="What people who can see your profile see"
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
