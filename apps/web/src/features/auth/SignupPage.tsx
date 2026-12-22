import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { signupSchema, USERNAME_RE, type SignupInput } from '@lockin/shared';
import { authApi } from '../../api/auth';
import { useAuth } from '../../auth/AuthProvider';
import { applyServerErrors } from '../../lib/forms';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { Alert } from '../../components/ui/Alert';
import { useDebounced } from '../../lib/useDebounced';
import { AuthLayout } from './AuthLayout';
import { allZones, detectedZone } from '../../lib/timezones';

export function SignupPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const zone = useMemo(() => detectedZone(), []);
  const zones = useMemo(() => allZones(zone), [zone]);
  const {
    register,
    handleSubmit,
    control,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({ resolver: zodResolver(signupSchema), defaultValues: { timezone: zone } });

  const username = useWatch({ control, name: 'username' })?.trim().toLowerCase() ?? '';
  const debounced = useDebounced(username);
  const valid = USERNAME_RE.test(debounced);
  const check = useQuery({
    queryKey: ['username-available', debounced],
    queryFn: () => authApi.usernameAvailable(debounced),
    enabled: valid,
    staleTime: 10_000,
  });
  const availability: 'idle' | 'checking' | 'free' | 'taken' = !USERNAME_RE.test(username)
    ? 'idle'
    : username !== debounced || check.isFetching
      ? 'checking'
      : check.data
        ? check.data.available
          ? 'free'
          : 'taken'
        : 'idle';

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      signIn(await authApi.signup(values));
      navigate('/today', { replace: true });
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  const usernameHint =
    availability === 'checking'
      ? 'Checking…'
      : availability === 'free'
        ? `✓ ${username} is available`
        : availability === 'taken'
          ? undefined
          : 'Lowercase letters, numbers and _ (3–20). Friends find you by this.';

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free forever. You start with an empty plan and build your own."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-board-3 underline-offset-4 hover:underline dark:text-gold"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Display name"
          autoComplete="name"
          autoFocus
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <TextField
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={
            errors.username?.message ?? (availability === 'taken' ? 'This username is taken' : undefined)
          }
          hint={usernameHint}
          {...register('username')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          hint="At least 8 characters."
          {...register('password')}
        />
        <SelectField
          label="Time zone"
          error={errors.timezone?.message}
          hint="Detected from your device. Your day and week follow this."
          {...register('timezone')}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, ' ')}
            </option>
          ))}
        </SelectField>
        <Button type="submit" full loading={isSubmitting} disabled={availability === 'taken'}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
