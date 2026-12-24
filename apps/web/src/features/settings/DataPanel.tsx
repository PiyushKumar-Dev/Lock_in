import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ImportCounts, ImportResult } from '@lockin/shared';
import { accountApi } from '../../api/account';
import { HttpError } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../../components/feedback/Toast';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { todayFor } from '../../lib/dates';
import { cn } from '../../lib/cn';
import { Card } from './Card';

const LABELS: Record<keyof ImportCounts, string> = {
  categories: 'Categories',
  templates: 'Day formats',
  days: 'Planned days',
  tasks: 'Tasks',
  weeks: 'Week plans',
  monthGoals: 'Month goals',
  foods: 'Saved foods',
  dietDays: 'Days of meals',
  routines: 'Workout routines',
  workoutDays: 'Days of workouts',
  bodyMeasurements: 'Body measurements',
  metrics: 'Daily numbers',
  metricLogs: 'Days of daily numbers',
};

/** Turns any object into a file the browser downloads. */
function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportCard() {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Card
      title="Download your data"
      intro="One .json file with your account, plans, tasks, scores and health data. Keep it as a backup or take it elsewhere."
    >
      <Button
        variant="secondary"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            download(`lockin-export-${todayFor(user?.timezone)}.json`, await accountApi.exportAll());
            toast.show('Export downloaded');
          } catch (e) {
            toast.show(e instanceof HttpError ? e.message : 'Export failed. Try again.', { tone: 'error' });
          } finally {
            setBusy(false);
          }
        }}
      >
        Download export
      </Button>
    </Card>
  );
}

/** Reads a picked file as text (FileReader works in every browser, old ones included). */
const readText = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(f);
  });

function Counts({ r }: { r: ImportResult }) {
  const rows = (Object.keys(LABELS) as Array<keyof ImportCounts>).filter((k) => r.counts[k] > 0);
  return (
    <div className="space-y-2 text-sm">
      {rows.length ? (
        <table className="w-full">
          <tbody>
            {rows.map((k) => (
              <tr key={k} className="border-b border-line-2 last:border-0">
                <td className="py-1.5">{LABELS[k]}</td>
                <td className="py-1.5 text-right tabular-nums">{r.counts[k]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-muted">Nothing new to add. Everything in this file is already here.</p>
      )}
      {r.settings && (
        <p className="text-muted">Your day start, streak line and targets will be taken from the file.</p>
      )}
      {r.mainGoal && <p className="text-muted">The file's main goal will become your main goal.</p>}
      {r.skipped.length > 0 && (
        <p className="text-muted">Not imported (Lock-in doesn't keep these): {r.skipped.join(', ')}.</p>
      )}
    </div>
  );
}

function ImportCard() {
  const qc = useQueryClient();
  const { setUser } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; data: Record<string, unknown> } | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (dryRun: boolean, data = file?.data, m = mode) => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const r = await accountApi.importLegacy({ data, mode: m, dryRun });
      if (dryRun) setPreview(r);
      else {
        setDone(r);
        setPreview(null);
        setFile(null);
        qc.invalidateQueries();
        setUser(await accountApi.me());
      }
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const pick = async (f: File | undefined) => {
    setPreview(null);
    setDone(null);
    setError(null);
    setFile(null);
    if (!f) return;
    try {
      const data = JSON.parse(await readText(f)) as unknown;
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not an object');
      setFile({ name: f.name, data: data as Record<string, unknown> });
      await run(true, data as Record<string, unknown>);
    } catch {
      setError('That file is not a tracker backup. Choose the .json file made with "Export backup".');
    }
  };

  return (
    <Card
      title="Bring in your old tracker"
      intro='Used the one-page tracker before? Choose the .json file you made there with "Export backup". You will see what comes in before anything is saved.'
    >
      {done && <Alert tone="success">Imported. Your scores and streak were recalculated.</Alert>}
      {error && <Alert>{error}</Alert>}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Backup file"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={busy && !preview}>
        {file ? 'Choose another file' : 'Choose backup file'}
      </Button>

      {file && preview && (
        <div className="space-y-4 border-t-2 border-line-2 pt-4">
          <p className="text-[15px] font-bold">{file.name}</p>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-[15px] font-bold">How to import</legend>
            {(
              [
                ['merge', 'Add to what I have', 'Keeps everything here and adds only what is missing.'],
                [
                  'replace',
                  'Replace everything',
                  'Deletes all your plans, tasks and health data here first.',
                ],
              ] as const
            ).map(([value, label, help]) => (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-2xl border-2 p-3.5',
                  mode === value ? 'border-accent-edge bg-accent-soft' : 'border-line',
                )}
              >
                <input
                  type="radio"
                  name="mode"
                  checked={mode === value}
                  onChange={() => {
                    setMode(value);
                    void run(true, file.data, value);
                  }}
                  className="mt-1 accent-[var(--accent-edge)]"
                />
                <span>
                  <span className="block text-[15px] font-bold">{label}</span>
                  <span className="block text-sm text-muted">{help}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <h3 className="mb-1 text-[15px] font-bold">What will come in</h3>
            <Counts r={preview} />
          </div>
          <Button
            variant={mode === 'replace' ? 'danger' : 'primary'}
            loading={busy}
            onClick={() => run(false)}
          >
            {mode === 'replace' ? 'Replace and import' : 'Import'}
          </Button>
        </div>
      )}
    </Card>
  );
}

export function DataPanel() {
  return (
    <div className="space-y-5">
      <ExportCard />
      <ImportCard />
    </div>
  );
}
