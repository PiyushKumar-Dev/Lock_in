import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { password } from '@lockin/shared';
import { authApi } from '../../api/auth';
import { applyServerErrors } from '../../lib/forms';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Alert } from '../../components/ui/Alert';
import { AuthLayout } from './AuthLayout';

const formSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: "Passwords don't match" });
type FormValues = z.infer<typeof formSchema>;

export function ResetPasswordPage() {
  const token = useSearchParams()[0].get('token') ?? '';
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await authApi.resetPassword(token, v.password);
      navigate('/login', {
        replace: true,
        state: { notice: 'Password changed. Sign in with your new password.' },
      });
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  if (!token) {
    return (
      <AuthLayout title="Link missing" subtitle="Open the link from your email again, or request a new one.">
        <Link
          to="/forgot-password"
          className="font-medium text-board-3 underline-offset-4 hover:underline dark:text-gold"
        >
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be signed out on every other device.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && (
          <Alert>
            {error}{' '}
            <Link to="/forgot-password" className="underline">
              Get a new link
            </Link>
          </Alert>
        )}
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          autoFocus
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
      </form>
    </AuthLayout>
  );
}
