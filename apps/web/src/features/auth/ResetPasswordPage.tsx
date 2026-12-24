import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { email, emailCode, password } from '@lockin/shared';
import { authApi } from '../../api/auth';
import { applyServerErrors } from '../../lib/forms';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Alert } from '../../components/ui/Alert';
import { AuthLayout } from './AuthLayout';

const formSchema = z
  .object({ email, code: emailCode, password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: "Passwords don't match" });
type FormValues = z.input<typeof formSchema>;

/** Step 2 of "forgot password": the emailed 6-digit code plus the new password. */
export function ResetPasswordPage() {
  const state = useLocation().state as { email?: string; notice?: string } | null;
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: state?.email ?? '', code: '', password: '', confirm: '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const parsed = formSchema.parse(v);
      await authApi.resetPassword(parsed.email, parsed.code, parsed.password);
      navigate('/login', {
        replace: true,
        state: { notice: 'Password changed. Sign in with your new password.' },
      });
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter the 6-digit code from the email. You'll be signed out on every other device."
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {state?.notice && !error && <Alert tone="success">{state.notice}</Alert>}
        {error && (
          <Alert>
            {error}{' '}
            <Link to="/forgot-password" className="underline">
              Get a new code
            </Link>
          </Alert>
        )}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus={!state?.email}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          autoFocus={Boolean(state?.email)}
          placeholder="123456"
          error={errors.code?.message}
          {...register('code')}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Repeat password"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm')}
        />
        <Button type="submit" full loading={isSubmitting}>
          Save password
        </Button>
        <p className="text-sm text-muted">
          No code?{' '}
          <Link to="/forgot-password" className="font-medium underline underline-offset-4">
            Send a new one
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
