import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { planningApi, qk } from '../../api/planning';
import { Button } from '../../components/ui/Button';
import { useApplyFormat } from './useApplyFormat';

export interface FormatProps {
  date: string;
  onApplied?: () => void;
}

/** For a day that already has a plan: choose one of your formats, then swap it in or add it to the end. */
export function FormatPicker({ date, onApplied }: FormatProps) {
  const formats = useQuery({ queryKey: qk.templates, queryFn: planningApi.templates });
  const apply = useApplyFormat(date, onApplied);
  const [id, setId] = useState('');
  const format = formats.data?.find((f) => f.id === id);
  if (!formats.data?.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <select
        aria-label="Day format"
        value={id}
        onChange={(e) => setId(e.target.value)}
        className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
      >
        <option value="">My day formats…</option>
        {formats.data.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      <Button
        variant="secondary"
        disabled={!format || apply.isPending}
        onClick={() => format && apply.mutate({ format })}
      >
        Use
      </Button>
      <Button
        variant="secondary"
        disabled={!format || apply.isPending}
        onClick={() => format && apply.mutate({ format, mode: 'append' })}
      >
        Add to end
      </Button>
    </span>
  );
}

/** For an empty day: your own formats as one-tap buttons, or a hint on how to make the first one. */
export function EmptyDayFormats({ date, onApplied }: FormatProps) {
  const formats = useQuery({ queryKey: qk.templates, queryFn: planningApi.templates });
  const apply = useApplyFormat(date, onApplied);
  if (formats.isLoading) return null;
  const link = 'font-medium text-ink underline underline-offset-4';
  if (!formats.data?.length)
    return (
      <p className="text-sm text-muted">
        Have days that repeat, like a class day or an exam day? Plan one, save it as a day format, and use it
        again with one tap.{' '}
        <Link to="/settings/templates" className={link}>
          Make a day format
        </Link>
      </p>
    );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="My day formats">
        {formats.data.map((f) => (
          <Button
            key={f.id}
            variant="secondary"
            disabled={apply.isPending}
            onClick={() => apply.mutate({ format: f })}
          >
            {f.name}
          </Button>
        ))}
      </div>
      <Link to="/settings/templates" className={`text-sm ${link}`}>
        Edit my day formats
      </Link>
    </div>
  );
}
