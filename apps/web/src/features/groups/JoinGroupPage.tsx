import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { socialApi, sk } from '../../api/social';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { useSocialAction } from '../friends/useSocial';

/** Opened from an invite link (/join/CODE): shows the group, then one click to join. */
export function JoinGroupPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const upper = code.toUpperCase();
  const q = useQuery({ queryKey: sk.invite(upper), queryFn: () => socialApi.invite(upper), retry: false });
  const join = useSocialAction(socialApi.join, (g) => `Welcome to ${g.name}`);

  if (q.data?.alreadyMember) return <Navigate to={`/groups/${q.data.id}`} replace />;
  return (
    <>
      <PageHeader title="Join a group" />
      {q.isLoading ? (
        <div className="h-40 max-w-md animate-pulse rounded-3xl bg-line-2" />
      ) : q.error || !q.data ? (
        <Empty title="This invite doesn't work" mood="sleepy" className="max-w-md">
          <p>The code may be mistyped or replaced by a new one. Ask for a fresh link.</p>
          <Link to="/groups" className="textlink text-ink">
            Your groups
          </Link>
        </Empty>
      ) : (
        <Empty title={q.data.name} mood="happy" className="max-w-md">
          {q.data.description && <p className="text-ink">{q.data.description}</p>}
          <p>
            {q.data.memberCount} {q.data.memberCount === 1 ? 'member' : 'members'}. You will see each other on
            the group's leaderboard and in its activity.
          </p>
          {q.data.full ? (
            <p className="font-bold text-bad">This group is full.</p>
          ) : (
            <Button
              full
              className="h-12! text-base!"
              loading={join.isPending}
              onClick={async () => {
                const g = await join.mutateAsync(upper);
                navigate(`/groups/${g.id}`, { replace: true });
              }}
            >
              Join group
            </Button>
          )}
        </Empty>
      )}
    </>
  );
}
