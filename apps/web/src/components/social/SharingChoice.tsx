import type { ProfileVisibility } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { useUpdateMe } from '../../features/settings/useMe';
import { cn } from '../../lib/cn';

const CHOICES: Array<[ProfileVisibility, string, string]> = [
  [
    'public',
    'Everyone',
    'Anyone signed in can see your progress, and you appear on the country and global leaderboards.',
  ],
  ['friends', 'Friends only', 'Only people you accepted as friends. You appear on friends and group boards.'],
  ['private', 'Only me', 'Nobody else sees your progress or finds you on a leaderboard, not even friends.'],
];

/** "Who can see my progress?" Saves as soon as you pick. Used in Settings → Privacy and on your own profile. */
export function SharingChoice() {
  const { user } = useAuth();
  const save = useUpdateMe(accountApi.patchPrivacy, {
    success: 'Sharing saved',
    refetch: [['profile'], ['leaderboard']],
  });
  if (!user) return null;
  return (
    <div role="radiogroup" aria-label="Who can see your progress" className="grid gap-2 sm:grid-cols-3">
      {CHOICES.map(([value, label, help]) => {
        const on = user.privacy.profile === value;
        return (
          <label
            key={value}
            className={cn(
              'flex cursor-pointer gap-3 rounded-2xl border-2 p-3.5',
              on ? 'border-accent-edge bg-accent-soft' : 'border-line hover:border-steel',
            )}
          >
            <input
              type="radio"
              name="sharing"
              value={value}
              checked={on}
              disabled={save.isPending}
              onChange={() => save.mutate({ profile: value })}
              className="mt-0.5 size-4.5 shrink-0 accent-[var(--accent-edge)]"
            />
            <span>
              <span className="block font-bold">{label}</span>
              <span className="block text-sm text-muted">{help}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
