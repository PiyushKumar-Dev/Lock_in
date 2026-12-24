import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { planningApi, qk } from '../../api/planning';
import { Button } from '../../components/ui/Button';
import { Chips } from '../../components/ui/Choice';
import { useReusePlan } from './useReusePlan';

export interface FormatProps {
  date: string;
  onDone?: () => void;
}

const useFormats = () => useQuery({ queryKey: qk.templates, queryFn: planningApi.templates });

/** For a day that already has a plan: choose one of your formats, then swap it in or add it to the end. */
export function FormatPicker({ date, onDone }: FormatProps) {
  const formats = useFormats();
  const reuse = useReusePlan(date, onDone);
  const [id, setId] = useState<string | null>(null);
  const format = formats.data?.find((f) => f.id === id);
  if (formats.isLoading) return null;
  if (!formats.data?.length) return <FormatHint />;
  return (
    <div className="space-y-4">
      <Chips
        label="Day format"
        options={formats.data.map((f) => ({ value: f.id, label: f.name }))}
        value={id}
        onChange={setId}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <Button disabled={!format || reuse.busy} onClick={() => format && reuse.useFormat(format)}>
          Replace the plan
        </Button>
        <Button
          variant="secondary"
          disabled={!format || reuse.busy}
          onClick={() => format && reuse.useFormat(format, 'append')}
        >
          Add to the end
        </Button>
      </div>
    </div>
  );
}

function FormatHint() {
  return (
    <p className="text-[15px] text-muted">
      Have days that repeat, like a class day or an exam day? Plan one, then save it as a day format to use it
      again with one tap.{' '}
      <Link to="/settings/templates" className="textlink text-ink">
        Make a day format
      </Link>
    </p>
  );
}

/** For an empty day: your own formats as one-tap buttons, or a hint on how to make the first one. */
export function EmptyDayFormats({ date, onDone }: FormatProps) {
  const formats = useFormats();
  const reuse = useReusePlan(date, onDone);
  if (formats.isLoading) return null;
  if (!formats.data?.length) return <FormatHint />;
  return (
    <div>
      <h3 className="mb-2 font-bold">My day formats</h3>
      <div className="flex flex-wrap gap-2" role="group" aria-label="My day formats">
        {formats.data.map((f) => (
          <button
            key={f.id}
            type="button"
            disabled={reuse.busy}
            onClick={() => reuse.useFormat(f)}
            className="chip"
          >
            {f.name}
          </button>
        ))}
      </div>
      <Link to="/settings/templates" className="textlink mt-3 inline-block text-[15px]">
        Edit my day formats
      </Link>
    </div>
  );
}
