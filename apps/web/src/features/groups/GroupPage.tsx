import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { socialApi, sk } from '../../api/social';
import { HttpError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { EditableText } from '../../components/ui/Editable';
import { PersonRow } from '../friends/PersonRow';
import { useSocialAction } from '../friends/useSocial';
import { Card } from '../settings/Card';
import { Board } from '../leaderboard/Board';
import { Feed } from '../feed/Feed';

export function GroupPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: sk.group(id), queryFn: () => socialApi.group(id) });
  const patch = useSocialAction(
    (v: { name?: string; description?: string }) => socialApi.patchGroup(id, v),
    'Saved',
  );
  const rotate = useSocialAction(
    () => socialApi.rotateCode(id),
    'New code made. The old link no longer works.',
  );
  const remove = useSocialAction(
    (userId: string) => socialApi.removeMember(id, userId),
    'Removed from the group',
  );
  const makeOwner = useSocialAction(
    (userId: string) => socialApi.makeOwner(id, userId),
    'Ownership handed over',
  );
  const leave = useSocialAction(() => socialApi.leave(id), 'You left the group');
  const del = useSocialAction(() => socialApi.deleteGroup(id), 'Group deleted');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (q.isLoading) return <div className="h-64 animate-pulse rounded-xl bg-line-2" aria-busy="true" />;
  if (q.error || !q.data)
    return (
      <div className="mx-auto max-w-md space-y-3 py-16 text-center">
        <h1 className="text-xl font-semibold">Group not found</h1>
        <p className="text-sm text-muted">
          {q.error instanceof HttpError && q.error.status === 404
            ? "It may have been deleted, or you're not a member."
            : 'Could not load the group.'}
        </p>
        <Link to="/groups" className="text-sm font-medium underline underline-offset-4">
          Your groups
        </Link>
      </div>
    );
  const g = q.data;
  const owner = g.role === 'owner';
  const link = `${window.location.origin}/join/${g.inviteCode}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.show('Invite link copied');
    } catch {
      toast.show(`Copy this link: ${link}`);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <Link to="/groups" className="text-sm text-muted hover:underline">
        ← Groups
      </Link>
      <header className="space-y-1">
        {owner ? (
          <>
            <h1 className="sr-only">{g.name}</h1>
            <EditableText
              label="Group name"
              value={g.name}
              maxLength={40}
              onCommit={(v) => v.trim() && v !== g.name && patch.mutate({ name: v.trim() })}
              className="-ml-2 h-11! text-2xl! font-semibold tracking-tight"
            />
          </>
        ) : (
          <h1 className="text-2xl font-semibold tracking-tight">{g.name}</h1>
        )}
        {owner ? (
          <EditableText
            label="Group description"
            value={g.description}
            maxLength={200}
            placeholder="Add a description"
            onCommit={(v) => v !== g.description && patch.mutate({ description: v.trim() })}
            className="-ml-2 text-sm text-muted"
          />
        ) : (
          g.description && <p className="text-sm text-muted">{g.description}</p>
        )}
        <p className="text-xs text-muted">
          {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'} of 50
        </p>
      </header>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">This week's leaderboard</h2>
          <Link
            to={`/leaderboard?scope=group&group=${g.id}`}
            className="text-sm font-medium underline underline-offset-4"
          >
            Month and all time →
          </Link>
        </div>
        <Board args={{ scope: 'group', groupId: g.id, period: 'week' }} />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Activity</h2>
        <Feed
          args={{ scope: 'group', groupId: g.id }}
          empty={
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
              No activity yet. New members show up here.
            </p>
          }
        />
      </section>

      <Card title="Invite people" intro="Anyone with this code or link can join while there's room.">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="rounded-lg bg-line-2 px-3 py-2 font-mono text-lg tracking-[0.3em]"
            aria-label="Invite code"
          >
            {g.inviteCode}
          </span>
          <Button variant="secondary" onClick={copy}>
            Copy invite link
          </Button>
          {owner && (
            <Button variant="ghost" loading={rotate.isPending} onClick={() => rotate.mutate(undefined)}>
              New code
            </Button>
          )}
        </div>
      </Card>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Members</h2>
        <ul className="divide-y divide-line-2 rounded-xl border border-line bg-surface px-4">
          {g.members.map((m) => (
            <PersonRow
              key={m.user.id}
              user={m.user}
              meta={m.role === 'owner' ? 'owner' : m.user.id === user?.id ? 'you' : undefined}
              actions={
                owner && m.user.id !== user?.id ? (
                  <>
                    <Button
                      variant="ghost"
                      className="h-8 px-3 text-xs"
                      onClick={() => makeOwner.mutate(m.user.id)}
                      aria-label={`Make ${m.user.displayName} the owner`}
                    >
                      Make owner
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-8 px-3 text-xs text-bad"
                      onClick={() => remove.mutate(m.user.id)}
                      aria-label={`Remove ${m.user.displayName} from the group`}
                    >
                      Remove
                    </Button>
                  </>
                ) : undefined
              }
            />
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <Button
          variant="secondary"
          loading={leave.isPending}
          onClick={async () => {
            await leave.mutateAsync(undefined);
            navigate('/groups', { replace: true });
          }}
        >
          Leave group
        </Button>
        {owner &&
          (confirmDelete ? (
            <>
              <Button
                variant="danger"
                loading={del.isPending}
                onClick={async () => {
                  await del.mutateAsync(undefined);
                  navigate('/groups', { replace: true });
                }}
              >
                Yes, delete for everyone
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" className="text-bad" onClick={() => setConfirmDelete(true)}>
              Delete group…
            </Button>
          ))}
      </div>
      {owner && g.memberCount > 1 && (
        <p className="text-xs text-muted">If you leave, the member who joined first becomes the owner.</p>
      )}
    </div>
  );
}
