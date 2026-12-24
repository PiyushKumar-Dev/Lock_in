import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation } from 'react-router-dom';
import { verifyEmailSchema } from '@lockin/shared';
import type { z } from 'zod';
import { authApi } from '../../api/auth';
import { useAuth } from '../../auth/AuthProvider';
import { applyServerErrors } from '../../lib/forms';
import { Alert } from '../../components/ui/Alert';
import { FullPageSpinner } from '../../components/ui/Spinner';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { AuthLayout } from './AuthLayout';

type FormValues = z.input<typeof verifyEmailSchema>;

/** Confirm your email by typing the 6-digit code from the email. */
export function VerifyEmailPage() {
  // Wait for the session check, so a signed-in user's email is filled in.
  return useAuth().status === 'loading' ? <FullPageSpinner /> : <VerifyEmailForm />;
}

function VerifyEmailForm() {
  const { status, user, setUser } = useAuth();
  const stateEmail = (useLocation().state as { email?: string } | null)?.email;
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: { email: user?.email ?? stateEmail ?? '', code: '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const r = await authApi.verifyEmail(v.email, v.code);
      setDone(true);
      if (status === 'signed-in') setUser(r.user);
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  const next = status === 'signed-in' ? '/today' : '/login';
  if (done || user?.emailVerified) {
    return (
      <AuthLayout title="Email confirmed">
        <Alert tone="success">You're confirmed and can now appear on leaderboards.</Alert>
        <Link
          to={next}
          className="font-medium text-board-3 underline-offset-4 hover:underline dark:text-gold"
        >
          {status === 'signed-in' ? 'Go to Today' : 'Sign in'}
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Confirm your email"
      subtitle="Enter the 6-digit code we emailed you. It works for 48 hours."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          readOnly={Boolean(user)}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          autoFocus
          placeholder="123456"
          error={errors.code?.message}
          {...register('code')}
        />
        <Button type="submit" full loading={isSubmitting}>
          Confirm email
        </Button>
        <p className="text-sm text-muted">
          No email?{' '}
          {resent ? (
            'If that account needs confirming, a new code is on its way (one per minute).'
          ) : (
            <button
              type="button"
              className="font-medium underline underline-offset-4"
              onClick={() => {
                const email = getValues('email');
                if (email) void authApi.resendVerification(email).then(() => setResent(true));
              }}
            >
              Send a new code
            </button>
          )}
        </p>
      </form>
    </AuthLayout>
  );
}
