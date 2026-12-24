import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { displayName, timezone, username } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import { CountryOptions } from '../../components/social/CountryOptions';
import { applyServerErrors } from '../../lib/forms';
import { allZones } from '../../lib/timezones';
import { useUpdateMe } from './useMe';

const schema = z.object({
  displayName,
  username,
  bio: z.string().trim().max(160),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .refine((s) => s === '' || /^https:\/\/\S+$/.test(s), 'Use an https:// link'),
  timezone,
  country: z.string(),
});
type Values = z.infer<typeof schema>;

export function ProfilePanel() {
  const { user } = useAuth();
  const zones = useMemo(() => allZones(user?.timezone ?? 'UTC'), [user?.timezone]);
  const [error, setError] = useState<string | null>(null);
  const save = useUpdateMe(accountApi.patchProfile, {
    success: 'Profile saved',
    refetch: [['day'], ['tasks'], ['summary'], ['profile'], ['leaderboard']],
  });
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isDirty },
    reset,
  } = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      displayName: user?.displayName ?? '',
      username: user?.username ?? '',
      bio: user?.bio ?? '',
      avatarUrl: user?.avatarUrl ?? '',
      timezone: user?.timezone ?? 'UTC',
      country: user?.country ?? '',
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const me = await save.mutateAsync({ ...v, bio: v.bio || null, country: v.country || null });
      reset({ ...v, avatarUrl: me.avatarUrl ?? '' });
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  return (
    <form
      onSubmit={onSubmit}
      className="max-w-xl space-y-4 rounded-xl border border-line bg-surface p-5"
      noValidate
    >
      {error && <Alert tone="error">{error}</Alert>}
      <TextField label="Display name" error={errors.displayName?.message} {...register('displayName')} />
      <TextField
        label="Username"
        error={errors.username?.message}
        hint="Friends find you by this. 3–20 characters: a–z, 0–9 and _."
        {...register('username')}
      />
      <TextField label="Bio" error={errors.bio?.message} hint="Up to 160 characters." {...register('bio')} />
      <TextField
        label="Picture link"
        error={errors.avatarUrl?.message}
        hint="Optional: an https:// link to a square image."
        placeholder="https://…"
        {...register('avatarUrl')}
      />
      <SelectField
        label="Country"
        error={errors.country?.message}
        hint="Optional. Shown with your progress, and puts you on that country's leaderboard if you share with everyone."
        {...register('country')}
      >
        <CountryOptions none="Prefer not to say" />
      </SelectField>
      <SelectField
        label="Time zone"
        error={errors.timezone?.message}
        hint="Your day, week and streak follow this."
        {...register('timezone')}
      >
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replace(/_/g, ' ')}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={save.isPending} disabled={!isDirty}>
          Save profile
        </Button>
        {user && (
          <Link to={`/u/${user.username}`} className="text-sm font-medium underline underline-offset-4">
            See your profile
          </Link>
        )}
      </div>
    </form>
  );
}
