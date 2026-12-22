import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  addDays,
  MEALS,
  sumBy,
  type DietDayDto,
  type DietEntryDto,
  type FoodDto,
  type Meal,
} from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { HttpError } from '../../api/client';
import { healthApi, hk } from '../../api/health';
import { newId } from '../../api/planning';
import { useToast } from '../../components/feedback/Toast';
import { Button } from '../../components/ui/Button';
import { DateNav, useDateParam } from '../../components/ui/DateNav';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';
import { longDate, relDay, shortDate, todayFor, weekdayShort } from '../../lib/dates';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { ReadoutCard } from '../today/Readout';
import { MiniBarChart } from './MiniBarChart';

const field =
  'h-9 rounded-md border border-line bg-surface px-2 text-sm outline-none focus:border-board-3 dark:focus:border-gold';
const mealOrder = (m: Meal) => MEALS.indexOf(m);
const withTotals = (d: DietDayDto): DietDayDto => ({
  ...d,
  protein: sumBy(d.entries, (e) => e.protein),
  kcal: sumBy(d.entries, (e) => e.kcal),
});
const emptyDiet = (date: string): DietDayDto => ({ date, water: null, entries: [], protein: 0, kcal: 0 });

export function NutritionPage() {
  const { user } = useAuth();
  const today = todayFor(user?.timezone);
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useDateParam(params, setParams, today);
  const [meal, setMeal] = useState<Meal>('Breakfast');
  const qc = useQueryClient();
  const s = user?.settings;

  const from = addDays(date, -6);
  const diet = useSyncedDoc<DietDayDto>({
    key: hk.diet(date),
    load: () => healthApi.diet(date),
    save: (d) => healthApi.putDiet(d),
    empty: emptyDiet(date),
    label: 'your meals',
    onSaved: () => qc.invalidateQueries({ queryKey: ['diet', 'range'] }),
  });
  const update = (fn: (d: DietDayDto) => DietDayDto) => diet.update((d) => withTotals(fn(d)));
  const day = diet.doc;
  const week = useQuery({
    queryKey: hk.dietRange(from, date),
    queryFn: () => healthApi.dietRange(from, date),
  });
  const foods = useQuery({ queryKey: hk.foods, queryFn: healthApi.foods });

  const add = (e: Partial<DietEntryDto>) =>
    update((d) => ({
      ...d,
      entries: [...d.entries, { id: newId(), meal, name: '', protein: null, kcal: null, ...e }],
    }));
  const patch = (id: string, p: Partial<DietEntryDto>) =>
    update((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) }));
  const copyYesterday = async () => {
    const y = await healthApi.diet(addDays(date, -1));
    if (!y.entries.length) return;
    update((d) => ({ ...d, entries: [...d.entries, ...y.entries.map((e) => ({ ...e, id: newId() }))] }));
  };

  const rows = [...day.entries].sort((a, b) => mealOrder(a.meal) - mealOrder(b.meal));
  // The day on screen uses the live copy; the other six come from the range query.
  const chart = useMemo(() => {
    const byDate = new Map((week.data ?? []).map((x) => [x.date, x.protein]));
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(from, i);
      return {
        label: `${weekdayShort(d)} ${Number(d.slice(8))}`,
        title: shortDate(d),
        value: d === date ? day.protein : (byDate.get(d) ?? 0),
      };
    });
  }, [week.data, from, date, day.protein]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{relDay(date, today) ?? 'Nutrition'}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{longDate(date)}</h1>
        </div>
        <DateNav date={date} today={today} onChange={setDate} />
      </header>

      <section aria-label="Nutrition summary" className="grid grid-cols-3 gap-3">
        <ReadoutCard
          label="Protein"
          value={`${day.protein} g`}
          sub={s?.proteinTarget ? `of ${s.proteinTarget} g` : 'set a target in Settings'}
          tone={s?.proteinTarget && day.protein >= s.proteinTarget ? 'good' : undefined}
        />
        <ReadoutCard
          label="Calories"
          value={Math.round(day.kcal)}
          sub={s?.kcalTarget ? `of ${s.kcalTarget} kcal` : 'kcal'}
        />
        <ReadoutCard
          label="Water"
          value={`${day.water ?? 0} L`}
          sub={s?.waterTarget ? `of ${s.waterTarget} L` : 'litres'}
          tone={s?.waterTarget && (day.water ?? 0) >= s.waterTarget ? 'good' : undefined}
        />
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-semibold">Quick add</h2>
        <div
          role="group"
          aria-label="Meal"
          className="mb-3 inline-flex flex-wrap rounded-lg border border-line p-0.5"
        >
          {MEALS.map((m) => (
            <button
              key={m}
              aria-pressed={meal === m}
              onClick={() => setMeal(m)}
              className={cn(
                'h-8 rounded-md px-3 text-sm font-medium text-muted',
                meal === m ? 'bg-board text-white dark:bg-gold dark:text-board' : 'hover:bg-line-2',
              )}
            >
              {m}
            </button>
          ))}
        </div>
        {foods.data?.length ? (
          <div className="flex flex-wrap gap-2">
            {foods.data.map((f) => (
              <button
                key={f.id}
                onClick={() => add({ name: f.name, protein: f.protein, kcal: f.kcal })}
                title={`Add to ${meal}`}
                className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm hover:border-board-3 hover:bg-line-2 dark:hover:border-gold"
              >
                <span>{f.name}</span>
                <b className="tabular-nums">{f.protein} g</b>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Your food list is empty. Add foods below for one-click logging.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-semibold">Eaten {date === today ? 'today' : `on ${shortDate(date)}`}</h2>
        {diet.isLoading ? (
          <div className="h-20 animate-pulse rounded-lg bg-line-2" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted">Nothing logged yet. Pick a food above, or add a row.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="pb-2 font-medium">Meal</th>
                  <th className="pb-2 font-medium">Food</th>
                  <th className="pb-2 text-right font-medium">Protein (g)</th>
                  <th className="pb-2 text-right font-medium">Calories</th>
                  <th className="sr-only">Delete</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="border-t border-line-2">
                    <td className="py-1 pr-2">
                      <select
                        aria-label="Meal"
                        value={e.meal}
                        onChange={(ev) => patch(e.id, { meal: ev.target.value as Meal })}
                        className={field}
                      >
                        {MEALS.map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1 pr-2">
                      <EditableText
                        label="Food"
                        value={e.name}
                        placeholder="What did you eat?"
                        onCommit={(name) => patch(e.id, { name })}
                      />
                    </td>
                    <td className="w-28 py-1 pr-2">
                      <EditableNumber
                        label="Protein grams"
                        value={e.protein}
                        max={500}
                        decimals={1}
                        step={1}
                        onCommit={(protein) => patch(e.id, { protein })}
                      />
                    </td>
                    <td className="w-28 py-1 pr-2">
                      <EditableNumber
                        label="Calories"
                        value={e.kcal}
                        max={10000}
                        step={10}
                        onCommit={(kcal) => patch(e.id, { kcal })}
                      />
                    </td>
                    <td className="w-10 py-1 text-right">
                      <button
                        onClick={() =>
                          update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }))
                        }
                        aria-label={`Delete ${e.name || 'row'}`}
                        className="grid size-8 place-items-center rounded-md text-muted hover:bg-bad/10 hover:text-bad"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => add({})}>
            Add a row
          </Button>
          <Button variant="secondary" onClick={() => void copyYesterday()}>
            Copy {shortDate(addDays(date, -1))}'s meals
          </Button>
          <span className="ml-auto flex items-center gap-2 text-sm">
            <label className="flex items-center gap-2 whitespace-nowrap">
              Water (L)
              <EditableNumber
                label="Water in litres"
                value={day.water}
                max={20}
                decimals={2}
                step={0.25}
                onCommit={(water) => update((d) => ({ ...d, water }))}
                className="w-20 border-line"
              />
            </label>
            <Button
              variant="secondary"
              onClick={() =>
                update((d) => ({ ...d, water: Math.round(((d.water ?? 0) + 0.25) * 100) / 100 }))
              }
            >
              Add 250 ml
            </Button>
          </span>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-2 font-semibold">Protein, last 7 days</h2>
        <MiniBarChart rows={chart} target={s?.proteinTarget} unit="g" />
      </section>

      <FoodList foods={foods.data ?? []} />
    </div>
  );
}

function FoodList({ foods }: { foods: FoodDto[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState({ name: '', protein: '', kcal: '' });
  const refresh = () => qc.invalidateQueries({ queryKey: hk.foods });
  const fail = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Something went wrong', { tone: 'error' });
  const add = useMutation({
    mutationFn: healthApi.addFood,
    onSuccess: () => setDraft({ name: '', protein: '', kcal: '' }),
    onError: fail,
    onSettled: refresh,
  });
  const patch = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Partial<FoodDto> }) => healthApi.patchFood(id, p),
    onError: fail,
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: healthApi.deleteFood, onError: fail, onSettled: refresh });

  return (
    <details className="rounded-xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-semibold">Food list ({foods.length})</summary>
      <p className="mt-2 text-sm text-muted">
        These are the buttons under Quick add. Protein and calories are your own estimates per serving.
      </p>
      {foods.length > 0 && (
        <table className="mt-2 w-full max-w-xl text-sm">
          <tbody>
            {foods.map((f) => (
              <tr key={f.id} className="border-t border-line-2">
                <td className="py-1 pr-2">
                  <EditableText
                    label="Food name"
                    value={f.name}
                    onCommit={(name) => name.trim() && patch.mutate({ id: f.id, p: { name } })}
                  />
                </td>
                <td className="w-24 py-1 pr-2">
                  <EditableNumber
                    label="Protein grams"
                    value={f.protein}
                    max={500}
                    decimals={1}
                    step={1}
                    onCommit={(v) => patch.mutate({ id: f.id, p: { protein: v ?? 0 } })}
                  />
                </td>
                <td className="w-24 py-1 pr-2">
                  <EditableNumber
                    label="Calories"
                    value={f.kcal}
                    max={10000}
                    step={10}
                    onCommit={(v) => patch.mutate({ id: f.id, p: { kcal: v ?? 0 } })}
                  />
                </td>
                <td className="w-10 text-right">
                  <button
                    onClick={() => remove.mutate(f.id)}
                    aria-label={`Delete ${f.name}`}
                    className="grid size-8 place-items-center rounded-md text-muted hover:bg-bad/10 hover:text-bad"
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim()) return;
          add.mutate({
            name: draft.name,
            protein: Number(draft.protein) || 0,
            kcal: Number(draft.kcal) || 0,
          });
        }}
      >
        <input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Food, e.g. Paneer 100 g"
          aria-label="New food name"
          maxLength={60}
          className={`${field} h-10 flex-1`}
        />
        <input
          value={draft.protein}
          onChange={(e) => setDraft({ ...draft, protein: e.target.value })}
          placeholder="Protein g"
          aria-label="New food protein"
          type="number"
          min={0}
          step="any"
          className={`${field} h-10 w-28`}
        />
        <input
          value={draft.kcal}
          onChange={(e) => setDraft({ ...draft, kcal: e.target.value })}
          placeholder="Calories"
          aria-label="New food calories"
          type="number"
          min={0}
          step="any"
          className={`${field} h-10 w-28`}
        />
        <Button type="submit" loading={add.isPending} disabled={!draft.name.trim()}>
          Add food
        </Button>
      </form>
    </details>
  );
}
