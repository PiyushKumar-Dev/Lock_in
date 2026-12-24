import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { password } from '@lockin/shared';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { accountApi } from '../../api/account';
import { authApi } from '../../api/auth';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import { applyServerErrors } from '../../lib/forms';
import { Card } from './Card';

function EmailCard() {
  const { user } = useAuth();
  const [sent, setSent] = useState(false);
  if (!user) return null;
  return (
    <Card title="Email">
      <p className="text-sm">
        {user.email}{' '}
        {user.emailVerified ? (
          <span className="ml-1 rounded-md bg-good/10 px-2 py-0.5 text-xs font-semibold text-good">
            Confirmed
          </span>
        ) : (
          <span className="ml-1 rounded-md bg-flame/15 px-2 py-0.5 text-xs font-semibold text-warn">
            Not confirmed
          </span>
        )}
      </p>
      {!user.emailVerified &&
        (sent ? (
          <p className="text-sm text-muted">
            A new code is on its way.{' '}
            <Link to="/verify-email" className="font-medium underline underline-offset-4">
              Enter it here
            </Link>
          </p>
        ) : (
          <Button
            variant="secondary"
            onClick={() => authApi.resendVerification(user.email).then(() => setSent(true))}
          >
            Send a confirmation code
          </Button>
        ))}
    </Card>
  );
}

const pwSchema = z
  .object({ current: z.string().min(1, 'Required'), next: password, again: z.string() })
  .refine((v) => v.next === v.again, { path: ['again'], message: "The two new passwords don't match" });
type PwValues = z.infer<typeof pwSchema>;

function PasswordCard() {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<PwValues>({
    resolver: zodResolver(pwSchema),
    defaultValues: { current: '', next: '', again: '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      await accountApi.changePassword(v.current, v.next);
      reset();
      toast.show('Password changed. Other devices were signed out.');
    } catch (err) {
      setError(applyServerErrors(err, setFieldError));
    }
  });

  return (
    <Card title="Change password" intro="Other devices signed in to your account will be signed out.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.current?.message}
          {...register('current')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.next?.message}
            hint="At least 8 characters."
            {...register('next')}
          />
          <TextField
            label="New password again"
            type="password"
            autoComplete="new-password"
            error={errors.again?.message}
            {...register('again')}
          />
        </div>
        <Button type="submit" loading={isSubmitting}>
          Change password
        </Button>
      </form>
    </Card>
  );
}

function DeleteCard() {
  const { user, clearSession } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const phrase = `DELETE ${user.username}`;

  return (
    <Card
      title="Delete account"
      intro="Deletes your account and everything in it: plans, tasks, scores, health data, friends and groups. This can't be undone. Download your data first if you want a copy."
    >
      {!open ? (
        <Button variant="danger" onClick={() => setOpen(true)}>
          Delete my account…
        </Button>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await accountApi.deleteAccount(confirm.trim(), pw);
              clearSession();
              navigate('/', { replace: true });
            } catch (err) {
              setError(err instanceof HttpError ? err.message : 'Could not reach the server. Try again.');
              setBusy(false);
            }
          }}
        >
          {error && <Alert>{error}</Alert>}
          <TextField
            label={`Type ${phrase} to confirm`}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
          <TextField
            label="Your password"
            type="password"
            autoComplete="current-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" variant="danger" loading={busy} disabled={confirm.trim() !== phrase || !pw}>
              Delete forever
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

export function AccountPanel() {
  return (
    <div className="space-y-6">
      <EmailCard />
      <PasswordCard />
      <DeleteCard />
    </div>
  );
}
