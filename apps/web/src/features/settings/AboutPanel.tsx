import { useState } from 'react';
import type { About } from '@lockin/shared';
import { accountApi } from '../../api/account';
import { useAuth } from '../../auth/AuthProvider';
import { Button } from '../../components/ui/Button';
import { AboutFields } from '../onboarding/AboutFields';
import { useUpdateMe } from './useMe';

const NONE: About = { role: null, focus: null };

/** What you do and what you're working on, changeable any time. */
export function AboutPanel() {
  const { user } = useAuth();
  const saved = user?.about ?? NONE;
  const [draft, setDraft] = useState<About | null>(null);
  const value = draft ?? saved;
  const save = useUpdateMe((about: About) => accountApi.patchProfile({ about }), { success: 'Saved' });
  const dirty = value.role !== saved.role || (value.focus ?? '') !== (saved.focus ?? '');
  return (
    <section
      aria-labelledby="about-title"
      className="max-w-xl space-y-4 rounded-xl border border-line bg-surface p-5"
    >
      <h2 id="about-title" className="font-semibold">
        What you're working on
      </h2>
      <AboutFields value={value} onChange={setDraft} />
      <Button
        disabled={!dirty}
        loading={save.isPending}
        onClick={() => save.mutate(value, { onSuccess: () => setDraft(null) })}
      >
        Save
      </Button>
    </section>
  );
}
