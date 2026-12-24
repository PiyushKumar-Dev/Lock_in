import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { socialApi, sk } from '../../api/social';
import { HttpError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../../components/feedback/Toast';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { EditableText } from '../../components/ui/Editable';
import { Empty } from '../../components/ui/Empty';
import { Icon } from '../../components/ui/Icon';
import { BOX } from '../../components/ui/Part';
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

  if (q.isLoading) return <div className="h-64 animate-pulse rounded-3xl bg-line-2" aria-busy="true" />;
  if (q.error || !q.data)
    return (
      <>
        <PageHeader title="Group not found" />
        <Empty title="This group isn't here" mood="sleepy">
          <p>
            {q.error instanceof HttpError && q.error.status === 404
              ? "It may have been deleted, or you're not a member."
              : 'Could not load the group. Try again in a moment.'}
          </p>
          <Link to="/groups" className="textlink text-ink">
            Your groups
          </Link>
        </Empty>
      </>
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
    <>
      <PageHeader
        title={g.name}
        sub={
          <>
            <Link to="/groups" className="textlink">
              All groups
            </Link>
            . {g.memberCount} of 50 {g.memberCount === 1 ? 'member' : 'members'}
          </>
        }
      />
      <div className="max-w-3xl space-y-7">
        {g.description && <p className="-mt-2">{g.description}</p>}

        <section aria-label="This week" className="space-y-3">
          <Board args={{ scope: 'group', groupId: g.id, period: 'week' }} />
          <Link to={`/leaderboard?scope=group&group=${g.id}`} className="textlink ml-1 inline-block">
            Month and all time
          </Link>
        </section>

        <Card title="Invite people" intro="Anyone with this code or link can join while there's room.">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="display rounded-2xl bg-line-2 px-4 py-2 text-xl tracking-[0.25em]"
              aria-label="Invite code"
            >
              {g.inviteCode}
            </span>
            <Button onClick={copy}>
              <Icon name="copy" className="size-4.5" />
              Copy invite link
            </Button>
            {owner && (
              <Button variant="ghost" loading={rotate.isPending} onClick={() => rotate.mutate(undefined)}>
                New code
              </Button>
            )}
          </div>
        </Card>

        <section className="space-y-3">
          <h2 className="display px-1 text-xl">Activity</h2>
          <Feed
            args={{ scope: 'group', groupId: g.id }}
            empty={
              <Empty title="Quiet in here" mood="sleepy">
                <p>New members, finished days and streaks show up here.</p>
              </Empty>
            }
          />
        </section>

        <section className="space-y-3">
          <h2 className="display px-1 text-xl">Members</h2>
          <ul aria-label="Members" className="card divide-y-2 divide-line-2">
            {g.members.map((m) => (
              <PersonRow
                key={m.user.id}
                user={m.user}
                meta={m.role === 'owner' ? 'Owner' : m.user.id === user?.id ? 'You' : undefined}
                actions={
                  owner && m.user.id !== user?.id ? (
                    <>
                      <Button
                        variant="ghost"
                        className="px-3! text-muted"
                        onClick={() => makeOwner.mutate(m.user.id)}
                        aria-label={`Make ${m.user.displayName} the owner`}
                      >
                        Make owner
                      </Button>
                      <Button
                        variant="ghost"
                        className="px-3! text-bad!"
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

        {owner && (
          <Card title="Name and description">
            <div className="space-y-3">
              <EditableText
                label="Group name"
                value={g.name}
                maxLength={40}
                onCommit={(v) => v.trim() && v !== g.name && patch.mutate({ name: v.trim() })}
                className={BOX}
              />
              <EditableText
                label="Group description"
                value={g.description}
                maxLength={200}
                placeholder="What is this group about?"
                onCommit={(v) => v !== g.description && patch.mutate({ description: v.trim() })}
                className={BOX}
              />
            </div>
          </Card>
        )}

        <div className="space-y-2 border-t-2 border-line pt-5">
          <div className="flex flex-wrap gap-3">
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
            {owner && (
              <ConfirmButton
                label="Delete group"
                name={g.name}
                question="Delete it for everyone?"
                onConfirm={async () => {
                  await del.mutateAsync(undefined);
                  navigate('/groups', { replace: true });
                }}
              />
            )}
          </div>
          {owner && g.memberCount > 1 && (
            <p className="text-sm text-muted">If you leave, the member who joined first becomes the owner.</p>
          )}
        </div>
      </div>
    </>
  );
}
