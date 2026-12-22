import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../feedback/Toast';
import { Button } from '../ui/Button';

/** Your profile link with a Copy button. Friends open it and press "Add friend". */
export function InviteLink() {
  const { user } = useAuth();
  const toast = useToast();
  const link = `${window.location.origin}/u/${user?.username ?? ''}`;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <code className="max-w-full truncate rounded-lg bg-line-2 px-3 py-2 text-sm">{link}</code>
      <Button
        variant="secondary"
        onClick={() =>
          navigator.clipboard
            ?.writeText(link)
            .then(() => toast.show('Link copied'))
            .catch(() => toast.show('Could not copy. Select the link and copy it.', { tone: 'error' }))
        }
      >
        Copy link
      </Button>
    </div>
  );
}
