import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { INVITE_CODE_RE, MAX_GROUPS_PER_USER } from '@lockin/shared';
import { socialApi, sk } from '../../api/social';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Card } from '../settings/Card';
import { useSocialAction } from '../friends/useSocial';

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
    <div className="max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Groups</h1>
        <p className="text-sm text-muted">
          A group shares a leaderboard and a feed. Up to 50 people, joined with an invite code.
        </p>
      </header>

      {list.isLoading ? (
        <div className="h-24 animate-pulse rounded-xl bg-line-2" />
      ) : groups.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {groups.map((g) => (
            <li key={g.id}>
              <Link
                to={`/groups/${g.id}`}
                className="block rounded-xl border border-line bg-surface p-4 hover:border-board-3 dark:hover:border-gold"
              >
                <p className="font-semibold">{g.name}</p>
                <p className="truncate text-sm text-muted">{g.description || 'No description'}</p>
                <p className="mt-2 text-xs text-muted">
                  {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                  {g.role === 'owner' && ' · you own it'}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          You're not in any group yet. Create one for your friends, or join with a code.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Join with a code" intro="Ask a member for the 6-character code or invite link.">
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
              className="h-10 w-32 rounded-lg border border-line bg-surface px-3 font-mono tracking-widest uppercase"
            />
            <Button type="submit" variant="secondary" disabled={!INVITE_CODE_RE.test(cleanCode)}>
              Look up
            </Button>
          </form>
        </Card>
        <Card title="Create a group">
          <form
            className="space-y-3"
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
              Create group
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
