import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MetricDto } from '@lockin/shared';
import { healthApi, hk } from '../../api/health';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { Empty } from '../../components/ui/Empty';
import { IconButton } from '../../components/ui/IconButton';
import { EditableNumber, EditableText } from '../../components/ui/Editable';

const MAX = 20;

/**
 * "Daily numbers": anything you want to count each day (pages read, steps, screen time…).
 * You fill them in on Today; Week shows the totals.
 */
export function NumbersPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: hk.metrics, queryFn: healthApi.metrics });
  const items = list.data ?? [];
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');

  const onErr = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Something went wrong', { tone: 'error' });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: hk.metrics });
    qc.invalidateQueries({ queryKey: ['metricLogs'] });
  };
  const add = useMutation({
    mutationFn: healthApi.addMetric,
    onSuccess: () => {
      setName('');
      setUnit('');
      refresh();
    },
    onError: onErr,
  });
  const patch = useMutation({
    mutationFn: ({ id, ...m }: Partial<MetricDto> & { id: string }) => healthApi.patchMetric(id, m),
    onSuccess: refresh,
    onError: onErr,
  });
  const del = useMutation({ mutationFn: healthApi.deleteMetric, onSuccess: refresh, onError: onErr });

  return (
    <section className="max-w-3xl space-y-4">
      <p className="text-muted">
        Anything you want to count each day, like pages read or minutes of screen time. You fill them in on
        Today, and Week adds them up. Deleting one also deletes what you logged for it.
      </p>
      <form
        className="card flex flex-wrap items-end gap-2 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate({ name: name.trim(), unit: unit.trim() });
        }}
      >
        <label className="min-w-40 flex-1 space-y-1.5 text-[15px]">
          <span className="font-bold">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="e.g. Pages read"
            className="field w-full"
          />
        </label>
        <label className="w-28 space-y-1.5 text-[15px]">
          <span className="font-bold">Unit</span>
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            maxLength={12}
            placeholder="pages"
            className="field w-full"
          />
        </label>
        <Button
          type="submit"
          className="h-11!"
          loading={add.isPending}
          disabled={!name.trim() || items.length >= MAX}
        >
          Add number
        </Button>
      </form>

      {items.length === 0 && !list.isLoading ? (
        <Empty title="No daily numbers yet">
          <p>Add one above, and it shows up on Today.</p>
        </Empty>
      ) : (
        <ul aria-label="Your daily numbers" className="card divide-y-2 divide-line-2 px-5">
          {items.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 lg:flex-nowrap">
              <EditableText
                label={`Name of ${m.name}`}
                value={m.name}
                maxLength={40}
                onCommit={(v) => v.trim() && v !== m.name && patch.mutate({ id: m.id, name: v.trim() })}
                className="-ml-2 w-auto! flex-1 basis-[calc(100%-3.5rem)] font-bold lg:basis-auto"
              />
              <IconButton
                icon="cross"
                danger
                label={`Delete ${m.name}`}
                onClick={() => del.mutate(m.id)}
                className="lg:order-last"
              />
              <select
                aria-label={`When is ${m.name} better`}
                value={m.better}
                onChange={(e) => patch.mutate({ id: m.id, better: e.target.value as MetricDto['better'] })}
                className="field h-10! rounded-xl! px-2!"
              >
                <option value="higher">At least</option>
                <option value="lower">At most</option>
              </select>
              <EditableNumber
                label={`Target for ${m.name}`}
                value={m.target}
                max={1_000_000}
                decimals={1}
                step={1}
                placeholder="Target"
                onCommit={(v) => v !== m.target && patch.mutate({ id: m.id, target: v })}
                className="w-22! rounded-xl! border-line!"
              />
              <EditableText
                label={`Unit of ${m.name}`}
                value={m.unit}
                maxLength={12}
                placeholder="unit"
                onCommit={(v) => v !== m.unit && patch.mutate({ id: m.id, unit: v.trim() })}
                className="w-20! rounded-xl! border-line!"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
