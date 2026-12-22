import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../../api/auth';
import { HttpError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { Alert } from '../../components/ui/Alert';
import { FullPageSpinner } from '../../components/ui/Spinner';
import { AuthLayout } from './AuthLayout';

export function VerifyEmailPage() {
  const token = useSearchParams()[0].get('token') ?? '';
  const { status, setUser } = useAuth();
  const [state, setState] = useState<'working' | 'done' | 'error'>(token ? 'working' : 'error');
  const [message, setMessage] = useState('This link is missing its token.');
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // StrictMode runs effects twice; the token is single-use
    started.current = true;
    authApi
      .verifyEmail(token)
      .then((r) => {
        setState('done');
        if (status === 'signed-in') setUser(r.user);
      })
      .catch((e) => {
        setState('error');
        setMessage(e instanceof HttpError ? e.message : 'Could not reach the server. Try again.');
      });
  }, [token, status, setUser]);

  if (state === 'working') return <FullPageSpinner />;
  const next = status === 'signed-in' ? '/today' : '/login';
  return (
    <AuthLayout title={state === 'done' ? 'Email confirmed' : 'Could not confirm email'}>
      {state === 'done' ? (
        <Alert tone="success">You're verified and can now appear on leaderboards.</Alert>
      ) : (
        <Alert>{message} You can send a new link from the banner after signing in.</Alert>
      )}
      <Link to={next} className="font-medium text-board-3 underline-offset-4 hover:underline dark:text-gold">
        {status === 'signed-in' ? 'Go to Today' : 'Sign in'}
      </Link>
    </AuthLayout>
  );
}
