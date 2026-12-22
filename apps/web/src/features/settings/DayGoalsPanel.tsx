import { achieveAndCelebrate } from '../../components/celebrate/GoalCelebration';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { applyServerErrors } from '../../lib/forms';
import { longDate } from '../../lib/dates';
import { Card } from './Card';
import { useUpdateMe } from './useMe';

/** Everything that depends on the day start or the streak line has to be fetched again after a change. */
const SCORE_KEYS = [['day'], ['summary'], ['range'], ['heatmap'], ['streak'], ['week'], ['month']];

// Number boxes hand back text; '' means "no target".
const optNum = (max: number) =>
  z
    .string()
    .trim()
    .refine(
      (s) => s === '' || (Number.isFinite(Number(s)) && Number(s) >= 0 && Number(s) <= max),
      `0 to ${max}`,
    );
const toNum = (s: string) => (s.trim() === '' ? null : Number(s));
const fromNum = (n: number | null | undefined) => (n == null ? '' : String(n));

const daySchema = z.object({
  dayStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time'),
  streakAt: z
    .string()
    .trim()
    .refine((s) => /^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= 100, '1 to 100'),
  proteinTarget: optNum(1000),
  kcalTarget: optNum(20000),
  waterTarget: optNum(20),
});
type DayValues = z.infer<typeof daySchema>;

function DaySettings() {
  const { user } = useAuth();
  const s = user?.settings;
  const [error, setError] = useState<string | null>(null);
  const save = useUpdateMe(accountApi.patchSettings, { success: 'Settings saved', refetch: SCORE_KEYS });
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isDirty },
  } = useForm<DayValues>({
    resolver: zodResolver(daySchema),
    values: {
      dayStart: s?.dayStart ?? '06:00',
      streakAt: String(s?.streakAt ?? 60),
      proteinTarget: fromNum(s?.proteinTarget),
      kcalTarget: fromNum(s?.kcalTarget),
      waterTarget: fromNum(s?.waterTarget),
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await save.mutateAsync({
        dayStart: v.dayStart,
        streakAt: Number(v.streakAt),
        proteinTarget: toNum(v.proteinTarget),
        kcalTarget: toNum(v.kcalTarget),
        waterTarget: toNum(v.waterTarget),
      });
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  return (
    <Card
      title="Your day"
      intro="When your day starts and what counts as a good day. Changing these re-scores your past days."
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Day starts at"
            type="time"
            error={errors.dayStart?.message}
            hint="Blocks before this time belong to the day before."
            {...register('dayStart')}
          />
          <TextField
            label="Streak line (day score)"
            inputMode="numeric"
            error={errors.streakAt?.message}
            hint="A day at or above this keeps your streak going."
            {...register('streakAt')}
          />
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Daily health targets (optional)</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Protein (g)"
              inputMode="numeric"
              error={errors.proteinTarget?.message}
              {...register('proteinTarget')}
            />
            <TextField
              label="Calories (kcal)"
              inputMode="numeric"
              error={errors.kcalTarget?.message}
              {...register('kcalTarget')}
            />
            <TextField
              label="Water (litres)"
              inputMode="decimal"
              error={errors.waterTarget?.message}
              {...register('waterTarget')}
            />
          </div>
        </fieldset>
        <Button type="submit" loading={save.isPending} disabled={!isDirty}>
          Save
        </Button>
      </form>
    </Card>
  );
}

const goalSchema = z.object({
  title: z.string().trim().min(1, 'Give your goal a name').max(120),
  targetDate: z.string(),
  company: z.string().trim().max(80),
});
type GoalValues = z.infer<typeof goalSchema>;

function MainGoalSettings() {
  const { user } = useAuth();
  const goal = user?.mainGoal ?? null;
  const [error, setError] = useState<string | null>(null);
  const save = useUpdateMe(accountApi.putMainGoal, { success: 'Main goal saved' });
  const achieve = useUpdateMe(achieveAndCelebrate);
  const reopen = useUpdateMe(accountApi.reopenMainGoal, { success: 'Goal reopened' });
  const clear = useUpdateMe(accountApi.clearMainGoal, { success: 'Main goal removed' });
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isDirty },
  } = useForm<GoalValues>({
    resolver: zodResolver(goalSchema),
    values: { title: goal?.title ?? '', targetDate: goal?.targetDate ?? '', company: goal?.company ?? '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await save.mutateAsync(v);
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  return (
    <Card
      title="Main goal"
      intro="The one big thing you're working towards. It sits at the top of every page with a countdown."
    >
      {goal?.done && (
        <Alert tone="success">
          Achieved{goal.doneAt ? ` on ${longDate(goal.doneAt.slice(0, 10))}` : ''}. Set a new goal or reopen
          this one.
        </Alert>
      )}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Goal"
          placeholder="e.g. Pass the final exam, Run a half marathon"
          error={errors.title?.message}
          {...register('title')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Target date (optional)"
            type="date"
            error={errors.targetDate?.message}
            {...register('targetDate')}
          />
          <TextField
            label="Where or with whom (optional)"
            placeholder="e.g. a company, a school, a race"
            error={errors.company?.message}
            {...register('company')}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={save.isPending} disabled={!isDirty}>
            Save goal
          </Button>
          {goal && !goal.done && (
            <Button
              type="button"
              variant="secondary"
              loading={achieve.isPending}
              onClick={() => achieve.mutate(undefined)}
            >
              Mark achieved
            </Button>
          )}
          {goal?.done && (
            <Button
              type="button"
              variant="secondary"
              loading={reopen.isPending}
              onClick={() => reopen.mutate(undefined)}
            >
              Reopen
            </Button>
          )}
          {goal && (
            <Button
              type="button"
              variant="ghost"
              loading={clear.isPending}
              onClick={() => clear.mutate(undefined)}
            >
              Remove goal
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

export function DayGoalsPanel() {
  return (
    <div className="space-y-6">
      <DaySettings />
      <MainGoalSettings />
    </div>
  );
}
