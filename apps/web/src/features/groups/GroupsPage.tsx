import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { INVITE_CODE_RE, MAX_GROUPS_PER_USER } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { PageHeader } from '../../components/layout/PageHeader';
import { PeopleTabs } from '../../components/layout/PageTabs';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { TextField } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { useSocialAction } from '../friends/useSocial';
import { Card } from '../settings/Card';

export function GroupsPage() {
  const navigate = useNavigate();
  const list = useQuery({ queryKey: sk.groups, queryFn: socialApi.groups });
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const create = useSocialAction(socialApi.createGroup, 'Group created');
  const groups = list.data ?? [];
  const cleanCode = code.trim().toUpperCase();

  return (
    <>
      <PageHeader title="Groups" sub="A leaderboard for your class, team or gang" />
      <PeopleTabs />
      <div className="max-w-3xl space-y-5">
        {list.isLoading ? (
          <div className="h-24 animate-pulse rounded-3xl bg-line-2" />
        ) : groups.length ? (
          <ul aria-label="Your groups" className="card divide-y-2 divide-line-2 overflow-hidden">
            {groups.map((g) => (
              <li key={g.id}>
                <Link
                  to={`/groups/${g.id}`}
                  className="flex min-h-16 items-center gap-3 px-5 py-3 hover:bg-line-2/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] leading-snug font-bold">{g.name}</span>
                    <span className="block truncate text-[15px] text-muted">
                      {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                      {g.role === 'owner' && ', you own it'}
                      {g.description && `. ${g.description}`}
                    </span>
                  </span>
                  <Icon name="next" className="size-5 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="You're not in a group yet">
            <p>Make one for your friends, or join one with a code. Up to 50 people fit in a group.</p>
          </Empty>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Card title="Join with a code" intro="Ask a member for the 6-character code or the invite link.">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (INVITE_CODE_RE.test(cleanCode)) navigate(`/join/${cleanCode}`);
              }}
            >
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                placeholder="ABC234"
                aria-label="Invite code"
                autoCapitalize="characters"
                className="field flex-1 font-bold tracking-[0.2em] uppercase"
              />
              <Button type="submit" className="h-11" disabled={!INVITE_CODE_RE.test(cleanCode)}>
                Look up
              </Button>
            </form>
          </Card>
          <Card title="Make a group">
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const g = await create.mutateAsync({ name: name.trim(), description: description.trim() });
                navigate(`/groups/${g.id}`);
              }}
            >
              <TextField label="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              <TextField
                label="Description (optional)"
                value={description}
                maxLength={200}
                onChange={(e) => setDescription(e.target.value)}
              />
              <Button
                type="submit"
                loading={create.isPending}
                disabled={!name.trim() || groups.length >= MAX_GROUPS_PER_USER}
              >
                Make group
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
