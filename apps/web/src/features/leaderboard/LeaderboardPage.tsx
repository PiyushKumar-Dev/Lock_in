import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { PERIODS, type LeaderboardScope, type Period } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { InviteLink } from '../../components/social/InviteLink';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { CountryOptions } from '../../components/social/CountryOptions';
import { Button } from '../../components/ui/Button';
import { SelectField } from '../../components/ui/Field';
import { useUpdateMe } from '../settings/useMe';
import { countryName } from '../../lib/countries';
import { cn } from '../../lib/cn';
import { Board } from './Board';

const PERIOD_LABEL: Record<Period, string> = { week: 'This week', month: 'This month', all: 'All time' };

/** The "nobody to compare with" state: a copyable link to your profile, where people can add you. */
export function InviteFriends() {
  return (
    <div className="space-y-3 rounded-xl border border-dashed border-line p-6 text-center">
      <p className="font-medium">It's just you so far.</p>
      <p className="text-sm text-muted">
        Send friends your profile link. Once they add you, you'll see each other here.
      </p>
      <InviteLink />
      <Link to="/friends?tab=find" className="inline-block text-sm font-medium underline underline-offset-4">
        Or find people by name
      </Link>
    </div>
  );
}

const tabClass = (active: boolean) =>
  cn(
    'rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap',
    active ? 'bg-board text-white dark:bg-board-3' : 'text-muted hover:bg-line-2 hover:text-ink',
  );

/** The country board before you've said where you are. Picking one saves it to your profile. */
function PickCountry() {
  const [code, setCode] = useState('');
  const save = useUpdateMe(accountApi.patchProfile, {
    success: 'Country saved',
    refetch: [['leaderboard'], ['profile']],
  });
  return (
    <form
      className="max-w-md space-y-3 rounded-xl border border-line bg-surface p-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ country: code });
      }}
    >
      <SelectField
        label="Which country do you want to compete in?"
        hint="You can change or remove it any time in Settings → Profile."
        value={code}
        onChange={(e) => setCode(e.target.value)}
      >
        <CountryOptions none="Choose a country" />
      </SelectField>
      <Button type="submit" disabled={!code} loading={save.isPending}>
        Show leaderboard
      </Button>
    </form>
  );
}

export function LeaderboardPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const groups = useQuery({ queryKey: sk.groups, queryFn: socialApi.groups });
  const rawScope = params.get('scope');
  const groupId = params.get('group') ?? undefined;
  const scope: LeaderboardScope =
    rawScope === 'global' || rawScope === 'country'
      ? rawScope
      : rawScope === 'group' && groupId
        ? 'group'
        : 'friends';
  const period = (PERIODS.find((p) => p === params.get('period')) ?? 'week') as Period;
  const set = (next: Record<string, string | undefined>) => {
    const merged = { scope, group: groupId, period, ...next };
    if (merged.scope !== 'group') merged.group = undefined;
    setParams(
      Object.fromEntries(Object.entries(merged).filter((e): e is [string, string] => Boolean(e[1]))),
      { replace: true },
    );
  };

  return (
    <div className="max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Leaderboard</h1>
        <p className="text-sm text-muted">
          Who showed up and did the work. Weeks start Monday in each person's time zone.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Which board" className="flex flex-wrap items-center gap-1">
          <button
            aria-pressed={scope === 'friends'}
            className={tabClass(scope === 'friends')}
            onClick={() => set({ scope: 'friends' })}
          >
            Friends
          </button>
          <button
            aria-pressed={scope === 'country'}
            className={tabClass(scope === 'country')}
            onClick={() => set({ scope: 'country' })}
          >
            {user?.country ? countryName(user.country) : 'Country'}
          </button>
          <button
            aria-pressed={scope === 'global'}
            className={tabClass(scope === 'global')}
            onClick={() => set({ scope: 'global' })}
          >
            Global
          </button>
          {(groups.data?.length ?? 0) > 0 && (
            <label className="flex items-center gap-1">
              <span className="sr-only">Group</span>
              <select
                value={scope === 'group' ? groupId : ''}
                onChange={(e) =>
                  e.target.value ? set({ scope: 'group', group: e.target.value }) : set({ scope: 'friends' })
                }
                className={cn(
                  'h-8 rounded-lg border border-line bg-surface px-2 text-sm',
                  scope === 'group' && 'border-board-3 font-medium dark:border-gold',
                )}
              >
                <option value="">Groups…</option>
                {groups.data!.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </nav>
        <div role="group" aria-label="Period" className="flex gap-1 rounded-xl bg-line-2 p-1">
          {PERIODS.map((p) => (
            <button
              key={p}
              aria-pressed={period === p}
              onClick={() => set({ period: p })}
              className={cn(
                'rounded-lg px-3 py-1 text-sm font-medium',
                period === p ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
              )}
            >
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
      </div>

      {scope === 'country' && !user?.country ? (
        <PickCountry />
      ) : (
        <Board
          key={`${scope}-${groupId}-${user?.country}-${period}`}
          args={{ scope, period, groupId: scope === 'group' ? groupId : undefined }}
          empty={scope === 'friends' ? <InviteFriends /> : undefined}
        />
      )}
    </div>
  );
}
