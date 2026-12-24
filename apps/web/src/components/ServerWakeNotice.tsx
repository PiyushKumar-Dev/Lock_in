import { useSyncExternalStore } from 'react';
import { serverWaking } from '../api/client';
import { Spinner } from './ui/Spinner';

/** True while any API request has been waiting longer than a few seconds. */
export const useServerWaking = () => useSyncExternalStore(serverWaking.subscribe, serverWaking.get);

/**
 * A small note at the top of the screen (toasts use the bottom) while the API is slow to answer. On the free hosting plan the
 * server sleeps when nobody has used it for a while, and the first request wakes it (up to a minute).
 */
export function ServerWakeNotice() {
  const waking = useServerWaking();
  if (!waking) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-3 z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-[15px] text-paper shadow-lg"
    >
      <Spinner className="size-4 shrink-0" />
      <span>
        <strong className="font-extrabold">Waking up the server…</strong> After a quiet spell the first load
        can take up to a minute. It's quick after that.
      </span>
    </div>
  );
}
