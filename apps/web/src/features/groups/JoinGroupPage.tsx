import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { socialApi, sk } from '../../api/social';
import { Button } from '../../components/ui/Button';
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
    <div className="mx-auto max-w-md space-y-4 py-10 text-center">
      {q.isLoading ? (
        <div className="h-40 animate-pulse rounded-xl bg-line-2" />
      ) : q.error || !q.data ? (
        <>
          <h1 className="text-xl font-semibold">This invite doesn't work</h1>
          <p className="text-sm text-muted">
            The code may be mistyped or replaced by a new one. Ask for a fresh link.
          </p>
          <Link to="/groups" className="text-sm font-medium underline underline-offset-4">
            Your groups
          </Link>
        </>
      ) : (
        <div className="space-y-4 rounded-xl border border-line bg-surface p-6">
          <p className="text-sm text-muted">You're invited to join</p>
          <h1 className="text-2xl font-semibold tracking-tight">{q.data.name}</h1>
          {q.data.description && <p className="text-sm">{q.data.description}</p>}
          <p className="text-sm text-muted">
            {q.data.memberCount} {q.data.memberCount === 1 ? 'member' : 'members'}. Members see each other on
            the group leaderboard and activity feed.
          </p>
          {q.data.full ? (
            <p className="text-sm font-medium text-bad">This group is full.</p>
          ) : (
            <Button
              loading={join.isPending}
              onClick={async () => {
                const g = await join.mutateAsync(upper);
                navigate(`/groups/${g.id}`, { replace: true });
              }}
            >
              Join group
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
