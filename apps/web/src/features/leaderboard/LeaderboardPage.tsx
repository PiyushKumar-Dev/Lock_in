import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addDays,
  daysBetween,
  mondayOf,
  monthDates,
  PERIODS,
  type LeaderboardScope,
  type Period,
} from '@lockin/shared';
import { accountApi } from '../../api/account';
import { socialApi, sk } from '../../api/social';
import { useAuth } from '../../auth/AuthProvider';
import { PageHeader } from '../../components/layout/PageHeader';
import { PeopleTabs } from '../../components/layout/PageTabs';
import { CountryOptions } from '../../components/social/CountryOptions';
import { InviteLink } from '../../components/social/InviteLink';
import { Button } from '../../components/ui/Button';
import { Chips, Segments } from '../../components/ui/Choice';
import { Empty } from '../../components/ui/Empty';
import { SelectField } from '../../components/ui/Field';
import { countryName } from '../../lib/countries';
import { todayFor } from '../../lib/dates';
import { useUpdateMe } from '../settings/useMe';
import { Board } from './Board';

const PERIOD_LABEL: Record<Period, string> = { week: 'Week', month: 'Month', all: 'All time' };

/** The "nobody to compare with" state: a link to your profile, where people can add you. */
export function InviteFriends() {
  return (
    <Empty title="It's just you so far" mood="happy">
      <p>Send a friend your link. Once they add you, you'll see each other here.</p>
      <InviteLink />
      <p>
        or{' '}
        <Link to="/friends?tab=find" className="textlink text-ink">
          find people by name
        </Link>
      </p>
    </Empty>
  );
}

/** The country board before you've said where you are. Picking one saves it to your profile. */
function PickCountry() {
  const [code, setCode] = useState('');
  const save = useUpdateMe(accountApi.patchProfile, {
    success: 'Country saved',
    refetch: [['leaderboard'], ['profile']],
  });
  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ country: code });
      }}
    >
      <SelectField
        label="Which country do you want to compete in?"
        hint="You can change or remove it any time in your profile settings."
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

/** How long this week's or month's race still runs. */
function timeLeft(period: Period, today: string) {
  if (period === 'all') return 'Everything since you joined';
  const end = period === 'week' ? addDays(mondayOf(today), 6) : monthDates(today.slice(0, 7)).at(-1)!;
  const left = daysBetween(today, end) + 1;
  return left === 1 ? `Last day of this ${period}` : `${left} days left this ${period}`;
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
    <>
      <PageHeader title="Leaderboard" sub={timeLeft(period, todayFor(user?.timezone))} />
      <PeopleTabs />
      <div className="max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Chips
            label="Which board"
            options={[
              { value: 'friends', label: 'My friends' },
              { value: 'country', label: user?.country ? countryName(user.country) : 'My country' },
              { value: 'global', label: 'Global' },
              ...(groups.data ?? []).map((g) => ({ value: `group:${g.id}`, label: g.name })),
            ]}
            value={scope === 'group' ? `group:${groupId}` : scope}
            onChange={(v) =>
              v.startsWith('group:') ? set({ scope: 'group', group: v.slice(6) }) : set({ scope: v })
            }
          />
          <Segments
            label="Period"
            options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }))}
            value={period}
            onChange={(p) => set({ period: p })}
            className="w-full sm:ml-auto sm:w-auto"
          />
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
    </>
  );
}
