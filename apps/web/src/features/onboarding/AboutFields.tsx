import { FOCUS_MAX, ROLE_INFO, ROLES, type About } from '@lockin/shared';
import { cn } from '../../lib/cn';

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
              'flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left font-bold transition-colors',
              value.role === r ? 'border-accent-edge bg-accent-soft' : 'border-line hover:border-steel',
            )}
          >
            <span aria-hidden="true" className="text-2xl leading-none">
              {ROLE_INFO[r].icon}
            </span>
            {ROLE_INFO[r].label}
          </button>
        ))}
      </div>
      {role && (
        <div className="space-y-2">
          <label htmlFor="focus" className="block font-bold">
            {role.question}
          </label>
          <div className="flex flex-wrap gap-2">
            {role.focuses.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={value.focus === f}
                onClick={() => onChange({ ...value, focus: value.focus === f ? null : f })}
                className="chip"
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
            className="field w-full"
          />
        </div>
      )}
    </div>
  );
}
