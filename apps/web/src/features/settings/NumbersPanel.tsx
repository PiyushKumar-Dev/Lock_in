import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MetricDto } from '@lockin/shared';
import { healthApi, hk } from '../../api/health';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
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
      <p className="text-sm text-muted">
        Daily numbers are anything you want to count each day, like pages read, steps or minutes of screen
        time. You fill them in on Today. Week adds them up. Deleting one also deletes what you logged for it.
      </p>
      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) add.mutate({ name: name.trim(), unit: unit.trim() });
        }}
      >
        <label className="min-w-40 flex-1 space-y-1 text-sm">
          <span className="font-medium">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="e.g. Pages read"
            className="h-10 w-full rounded-lg border border-line bg-surface px-3"
          />
        </label>
        <label className="w-28 space-y-1 text-sm">
          <span className="font-medium">Unit</span>
          <input
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            maxLength={12}
            placeholder="pages"
            className="h-10 w-full rounded-lg border border-line bg-surface px-3"
          />
        </label>
        <Button type="submit" loading={add.isPending} disabled={!name.trim() || items.length >= MAX}>
          Add number
        </Button>
      </form>

      {items.length === 0 && !list.isLoading ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          No daily numbers yet. Add one above.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-line">
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Unit</th>
                <th className="px-3 py-2 font-medium">Daily target</th>
                <th className="px-3 py-2 font-medium">Better when</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id} className="border-b border-line-2 last:border-0">
                  <td className="px-3 py-1.5">
                    <EditableText
                      label={`Name of ${m.name}`}
                      value={m.name}
                      maxLength={40}
                      onCommit={(v) => v.trim() && v !== m.name && patch.mutate({ id: m.id, name: v.trim() })}
                    />
                  </td>
                  <td className="w-28 px-3 py-1.5">
                    <EditableText
                      label={`Unit of ${m.name}`}
                      value={m.unit}
                      maxLength={12}
                      onCommit={(v) => v !== m.unit && patch.mutate({ id: m.id, unit: v.trim() })}
                    />
                  </td>
                  <td className="w-32 px-3 py-1.5">
                    <EditableNumber
                      label={`Target for ${m.name}`}
                      value={m.target}
                      max={1_000_000}
                      decimals={1}
                      step={1}
                      onCommit={(v) => v !== m.target && patch.mutate({ id: m.id, target: v })}
                    />
                  </td>
                  <td className="w-36 px-3 py-1.5">
                    <select
                      aria-label={`When is ${m.name} better`}
                      value={m.better}
                      onChange={(e) =>
                        patch.mutate({ id: m.id, better: e.target.value as MetricDto['better'] })
                      }
                      className="h-9 rounded-lg border border-line bg-surface px-2"
                    >
                      <option value="higher">Higher</option>
                      <option value="lower">Lower</option>
                    </select>
                  </td>
                  <td className="w-12 px-3 py-1.5 text-right">
                    <button
                      aria-label={`Delete ${m.name}`}
                      className="rounded-md px-2 py-1 text-muted hover:bg-line-2 hover:text-bad"
                      onClick={() => del.mutate(m.id)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
