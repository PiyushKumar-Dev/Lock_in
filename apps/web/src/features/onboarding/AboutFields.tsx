import { FOCUS_MAX, ROLE_INFO, ROLES, type About } from '@lockin/shared';
import { cn } from '../../lib/cn';

export const chip = (on: boolean) =>
  cn(
    'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
    on ? 'border-board bg-board text-white dark:bg-board-3' : 'border-line bg-surface hover:bg-line-2',
  );

/** "What do you do?" and "What are you working on?", used in setup and in Settings → Profile. */
export function AboutFields({ value, onChange }: { value: About; onChange: (a: About) => void }) {
  const role = value.role ? ROLE_INFO[value.role] : null;
  return (
    <div className="space-y-5">
      <div role="group" aria-label="What do you do?" className="grid gap-2 sm:grid-cols-2">
        {ROLES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={value.role === r}
            onClick={() =>
              onChange(value.role === r ? { role: null, focus: null } : { role: r, focus: null })
            }
            className={cn(
              'flex items-center gap-3 rounded-lg border p-3 text-left text-sm font-medium transition-colors',
              value.role === r
                ? 'border-board-3 bg-board-3/5 dark:border-gold'
                : 'border-line hover:bg-line-2',
            )}
          >
            <span aria-hidden="true" className="text-xl leading-none">
              {ROLE_INFO[r].icon}
            </span>
            {ROLE_INFO[r].label}
          </button>
        ))}
      </div>
      {role && (
        <div className="space-y-2">
          <label htmlFor="focus" className="block text-sm font-medium">
            {role.question}
          </label>
          <div className="flex flex-wrap gap-2">
            {role.focuses.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={value.focus === f}
                onClick={() => onChange({ ...value, focus: value.focus === f ? null : f })}
                className={chip(value.focus === f)}
              >
                {f}
              </button>
            ))}
          </div>
          <input
            id="focus"
            value={value.focus ?? ''}
            onChange={(e) => onChange({ ...value, focus: e.target.value || null })}
            maxLength={FOCUS_MAX}
            placeholder="Or say it in your own words"
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm"
          />
        </div>
      )}
    </div>
  );
}
