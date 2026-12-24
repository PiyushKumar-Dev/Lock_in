import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthResponse, MeDto } from '@lockin/shared';
import { lastRefreshFailed, onSessionEnd, refreshSession, setAccessToken } from '../api/client';
import { offlineUser } from '../lib/offline';
import { applyLock } from '../components/lock/useLock';
import { authApi } from '../api/auth';

interface AuthState {
  status: 'signed-in' | 'signed-out';
  user: MeDto | null;
  signIn: (session: AuthResponse) => void;
  setUser: (user: MeDto) => void;
  signOut: () => Promise<void>;
  /** Forget the session on this tab without calling the server (used after deleting the account). */
  clearSession: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // A browser that was signed in opens the app at once with the profile it saved. The session is renewed in
  // the background: requests wait for it (see api() in api/client.ts), and if it has ended, clear() below
  // signs this tab out. Without a saved profile nobody has signed in here, so no renewal is tried.
  const [user, setUserState] = useState<MeDto | null>(() => offlineUser.load());
  const status: AuthState['status'] = user ? 'signed-in' : 'signed-out';

  const signIn = useCallback((s: AuthResponse) => {
    setAccessToken(s.accessToken);
    setUserState(s.user);
    offlineUser.save(s.user);
  }, []);
  const setUser = useCallback((u: MeDto) => {
    setUserState(u);
    offlineUser.save(u);
  }, []);

  const qc = useQueryClient();
  const clear = useCallback(() => {
    setAccessToken(null);
    setUserState(null);
    offlineUser.clear();
    qc.clear(); // the next person to sign in on this tab must not see cached data
  }, [qc]);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clear();
    }
  }, [clear]);

  useEffect(() => {
    onSessionEnd(clear);
    if (!offlineUser.load()) return;
    let alive = true;
    void refreshSession().then((s) => {
      if (!alive) return;
      if (s) signIn(s);
      else if (!lastRefreshFailed()) clear();
      // Offline, or the server could not answer: stay in the app with the saved copy. The next request
      // renews the session again.
    });
    return () => {
      alive = false;
    };
  }, [clear, signIn]);

  // Your lock's colour is the app's colour. Before paint, so it never flashes in another one.
  useLayoutEffect(() => applyLock(user?.settings.lock), [user?.settings.lock]);

  const value = useMemo(
    () => ({ status, user, signIn, setUser, signOut, clearSession: clear }),
    [status, user, signIn, setUser, signOut, clear],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
