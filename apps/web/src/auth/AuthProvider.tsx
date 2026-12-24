import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthResponse, MeDto } from '@lockin/shared';
import { lastRefreshWasOffline, onSessionEnd, refreshSession, setAccessToken } from '../api/client';
import { offlineUser } from '../lib/offline';
import { authApi } from '../api/auth';

interface AuthState {
  status: 'loading' | 'signed-in' | 'signed-out';
  user: MeDto | null;
  signIn: (session: AuthResponse) => void;
  setUser: (user: MeDto) => void;
  signOut: () => Promise<void>;
  /** Forget the session on this tab without calling the server (used after deleting the account). */
  clearSession: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<MeDto | null>(null);
  // Nobody has signed in on this browser (no saved profile, which sign-in always writes and sign-out
  // always clears): start signed out and skip the refresh call. Public pages then open at once, even
  // while the API is asleep, and there's no pointless 401.
  const [status, setStatus] = useState<AuthState['status']>(() =>
    offlineUser.load() ? 'loading' : 'signed-out',
  );

  const signIn = useCallback((s: AuthResponse) => {
    setAccessToken(s.accessToken);
    setUserState(s.user);
    offlineUser.save(s.user);
    setStatus('signed-in');
  }, []);
  const setUser = useCallback((u: MeDto) => {
    setUserState(u);
    offlineUser.save(u);
  }, []);

  const qc = useQueryClient();
  const clear = useCallback(() => {
    setAccessToken(null);
    setUserState(null);
    setStatus('signed-out');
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

  // On load, try the refresh cookie once: a returning user lands straight in the app.
  useEffect(() => {
    onSessionEnd(clear);
    if (!offlineUser.load()) return; // signed out from the start (see useState above)
    let alive = true;
    refreshSession().then((s) => {
      if (!alive) return;
      if (s) return signIn(s);
      // Offline with a saved profile: open the app with the saved copy. There's no access token, so the
      // first request after the connection returns gets 401, refreshes the session and carries on.
      const saved = lastRefreshWasOffline() ? offlineUser.load() : null;
      if (saved) {
        setUserState(saved);
        setStatus('signed-in');
      } else setStatus('signed-out');
    });
    return () => {
      alive = false;
    };
  }, [clear, signIn]);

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
