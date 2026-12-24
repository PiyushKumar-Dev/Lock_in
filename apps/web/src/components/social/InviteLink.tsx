import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../feedback/Toast';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

/**
 * Your profile link, to send to friends: they open it and press "Add friend". Phones open their own share
 * menu (WhatsApp and the rest); everywhere else the link is copied.
 */
export function InviteLink() {
  const { user } = useAuth();
  const toast = useToast();
  const link = `${window.location.origin}/u/${user?.username ?? ''}`;
  const copy = () =>
    navigator.clipboard
      ?.writeText(link)
      .then(() => toast.show('Link copied'))
      .catch(() => toast.show('Could not copy. Select the link and copy it.', { tone: 'error' }));
  const canShare = typeof navigator.share === 'function';
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <code className="max-w-full truncate rounded-xl bg-line-2 px-3 py-2 font-sans text-[15px] font-semibold text-ink">
        {link}
      </code>
      <Button variant={canShare ? 'ghost' : 'primary'} onClick={copy}>
        <Icon name="copy" className="size-4.5" />
        Copy link
      </Button>
      {canShare && (
        <Button
          onClick={() =>
            // Closing the share menu rejects too, and needs no message.
            navigator.share({ title: 'Lock-in', text: 'Add me on Lock-in', url: link }).catch(() => {})
          }
        >
          Send it
        </Button>
      )}
    </div>
  );
}
