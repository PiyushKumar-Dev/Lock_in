import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { cn } from '../../lib/cn';
import { currentTheme, setTheme } from '../../lib/theme';
import { Avatar } from '../social/Avatar';

const item = 'block w-full rounded-xl px-3 py-2.5 text-left font-bold hover:bg-line-2';

/** Your picture, and behind it: profile, settings, dark mode and signing out. */
export function AccountMenu({ withName }: { withName?: boolean }) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [theme, setThemeState] = useState(currentTheme);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  if (!user) return null;
  const close = () => setOpen(false);
  return (
    <div ref={box} className="relative" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex items-center gap-2.5 rounded-full',
          withName && 'w-full rounded-2xl p-2 text-left hover:bg-line-2',
        )}
      >
        <Avatar name={user.displayName} url={user.avatarUrl} />
        {withName && <span className="min-w-0 flex-1 truncate font-bold">{user.displayName}</span>}
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute z-30 w-60 rounded-2xl border-2 border-line bg-surface p-1.5 shadow-lg',
            withName ? 'bottom-full left-0 mb-2' : 'top-full right-0 mt-2',
          )}
        >
          <div className="px-3 py-2">
            <p className="truncate font-extrabold">{user.displayName}</p>
            <p className="truncate text-sm text-muted">@{user.username}</p>
          </div>
          <Link role="menuitem" to={`/u/${user.username}`} onClick={close} className={item}>
            Your profile
          </Link>
          <Link role="menuitem" to="/settings" onClick={close} className={item}>
            Settings
          </Link>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              const next = theme === 'dark' ? 'light' : 'dark';
              setTheme(next);
              setThemeState(next);
            }}
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <button type="button" role="menuitem" className={cn(item, 'text-bad')} onClick={() => signOut()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
