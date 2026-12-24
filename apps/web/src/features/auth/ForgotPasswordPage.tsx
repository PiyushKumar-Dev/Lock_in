import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@lockin/shared';
import { authApi } from '../../api/auth';
import { applyServerErrors } from '../../lib/forms';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { Alert } from '../../components/ui/Alert';
import { AuthLayout } from './AuthLayout';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      const { message } = await authApi.forgotPassword(email);
      // Straight to step 2, where the emailed code is typed in.
      navigate('/reset-password', { state: { email, notice: message } });
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a 6-digit code that works for 30 minutes."
      footer={
        <Link
          to="/login"
          className="font-medium text-board-3 underline-offset-4 hover:underline dark:text-gold"
        >
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" full loading={isSubmitting}>
          Send code
        </Button>
      </form>
    </AuthLayout>
  );
}
