import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Bars, type BarItem } from '../../components/ui/Charts';
import { Chips } from '../../components/ui/Choice';
import { EditableNumber, EditableText } from '../../components/ui/Editable';
import { Facts } from '../../components/ui/Facts';
import { IconButton } from '../../components/ui/IconButton';
import { More } from '../../components/ui/More';
import { shortDate, todayFor, weekdayShort } from '../../lib/dates';
import { useDateParam } from '../../lib/useDateParam';
import { useSyncedDoc } from '../../lib/useSyncedDoc';
import { Amount } from './Amount';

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
  const [date] = useDateParam(today);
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
  const target = s?.proteinTarget;
  // The day on screen uses the live copy; the other six come from the range query.
  const bars = useMemo(() => {
    const byDate = new Map((week.data ?? []).map((x) => [x.date, x.protein]));
    return Array.from({ length: 7 }, (_, i): BarItem => {
      const d = addDays(from, i);
      const value = d === date ? day.protein : (byDate.get(d) ?? 0);
      return {
        id: d,
        label: weekdayShort(d),
        value,
        title: shortDate(d),
        text: `${value} g${target ? ` of ${target} g` : ''}`,
        strong: !target || value >= target,
      };
    });
  }, [week.data, from, date, day.protein, target]);

  return (
    <div className="max-w-4xl space-y-5">
      <Facts
        label="Nutrition summary"
        items={[
          {
            label: 'Protein',
            value: `${day.protein} g`,
            sub: target ? `of ${target} g` : undefined,
            tone: target && day.protein >= target ? 'good' : undefined,
          },
          {
            label: 'Calories',
            value: Math.round(day.kcal),
            sub: s?.kcalTarget ? `of ${s.kcalTarget}` : undefined,
          },
          {
            label: 'Water',
            value: `${day.water ?? 0} L`,
            sub: s?.waterTarget ? `of ${s.waterTarget} L` : undefined,
            tone: s?.waterTarget && (day.water ?? 0) >= s.waterTarget ? 'good' : undefined,
          },
        ]}
      />

      <section className="card space-y-5 p-5 sm:p-6">
        <h2 className="display text-xl">What did you eat?</h2>
        <div className="space-y-3">
          <Chips
            label="Meal"
            options={MEALS.map((m) => ({ value: m, label: m }))}
            value={meal}
            onChange={setMeal}
          />
          <div className="flex flex-wrap gap-2">
            {foods.data?.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => add({ name: f.name, protein: f.protein, kcal: f.kcal })}
                title={`Add to ${meal}`}
                className="flex min-h-10 items-center gap-2 rounded-[0.875rem] bg-line-2 px-3.5 text-[15px] font-bold hover:bg-line"
              >
                {f.name}
                <span className="font-semibold text-muted">{f.protein} g</span>
              </button>
            ))}
            <Button variant="secondary" onClick={() => add({})}>
              Something else
            </Button>
          </div>
          {foods.data?.length === 0 && (
            <p className="text-[15px] text-muted">
              Save what you eat often in the food list below, and add it here with one press.
            </p>
          )}
        </div>

        {diet.isLoading ? (
          <div className="h-20 animate-pulse rounded-2xl bg-line-2" />
        ) : rows.length === 0 ? (
          <Button variant="ghost" className="-ml-4 text-muted" onClick={() => void copyYesterday()}>
            Copy the meals of {shortDate(addDays(date, -1))}
          </Button>
        ) : (
          <ul aria-label="Eaten" className="divide-y-2 divide-line-2 border-t-2 border-line-2">
            {rows.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-1 gap-y-0.5 py-2 sm:flex-nowrap">
                <EditableText
                  label="Food"
                  value={e.name}
                  placeholder="What was it?"
                  onCommit={(name) => patch(e.id, { name })}
                  className="-ml-2 w-auto! min-w-0 flex-1 basis-[calc(100%-3.5rem)] font-bold sm:basis-auto"
                />
                <IconButton
                  icon="cross"
                  danger
                  label={`Delete ${e.name || 'row'}`}
                  onClick={() => update((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }))}
                  className="sm:order-last"
                />
                <select
                  aria-label="Meal"
                  value={e.meal}
                  onChange={(ev) => patch(e.id, { meal: ev.target.value as Meal })}
                  className="-ml-1 h-10 flex-1 rounded-lg bg-transparent text-[15px] font-semibold text-muted hover:text-ink sm:flex-none"
                >
                  {MEALS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <Amount unit="g">
                  <EditableNumber
                    label="Protein grams"
                    value={e.protein}
                    max={500}
                    decimals={1}
                    step={1}
                    onCommit={(protein) => patch(e.id, { protein })}
                  />
                </Amount>
                <Amount unit="kcal">
                  <EditableNumber
                    label="Calories"
                    value={e.kcal}
                    max={10000}
                    step={10}
                    onCommit={(kcal) => patch(e.id, { kcal })}
                  />
                </Amount>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t-2 border-line-2 pt-4">
          <span className="font-bold">Water</span>
          <Amount unit="litres">
            <EditableNumber
              label="Water in litres"
              value={day.water}
              max={20}
              decimals={2}
              step={0.25}
              placeholder="0"
              onCommit={(water) => update((d) => ({ ...d, water }))}
            />
          </Amount>
          <Button
            variant="secondary"
            className="ml-auto"
            onClick={() => update((d) => ({ ...d, water: Math.round(((d.water ?? 0) + 0.25) * 100) / 100 }))}
          >
            Add 250 ml
          </Button>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="display mb-2 text-xl">Protein in the last 7 days</h2>
        <Bars label="Protein in the last 7 days" items={bars} line={target} unit=" g" height="h-40" />
        {!target && (
          <p className="mt-2 text-[15px] text-muted">
            A line to reach shows up here once you set a protein target in Settings.
          </p>
        )}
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
    <More label={`Your food list${foods.length ? ` (${foods.length})` : ''}`}>
      <div className="card space-y-4 p-5 sm:p-6">
        <p className="text-[15px] text-muted">
          Foods you eat often, with your own estimate for one serving. Each one is a button above.
        </p>
        {foods.length > 0 && (
          <ul aria-label="Food list" className="divide-y-2 divide-line-2">
            {foods.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-1 py-1.5 sm:flex-nowrap">
                <EditableText
                  label="Food name"
                  value={f.name}
                  onCommit={(name) => name.trim() && patch.mutate({ id: f.id, p: { name } })}
                  className="-ml-2 w-auto! flex-1 basis-[calc(100%-3.5rem)] font-bold sm:basis-auto"
                />
                <IconButton
                  icon="cross"
                  danger
                  label={`Delete ${f.name}`}
                  onClick={() => remove.mutate(f.id)}
                  className="sm:order-last"
                />
                <Amount unit="g protein">
                  <EditableNumber
                    label="Protein grams"
                    value={f.protein}
                    max={500}
                    decimals={1}
                    step={1}
                    onCommit={(v) => patch.mutate({ id: f.id, p: { protein: v ?? 0 } })}
                  />
                </Amount>
                <Amount unit="kcal">
                  <EditableNumber
                    label="Calories"
                    value={f.kcal}
                    max={10000}
                    step={10}
                    onCommit={(v) => patch.mutate({ id: f.id, p: { kcal: v ?? 0 } })}
                  />
                </Amount>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-wrap gap-2"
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
            className="field flex-1 basis-full sm:basis-40"
          />
          <input
            value={draft.protein}
            onChange={(e) => setDraft({ ...draft, protein: e.target.value })}
            placeholder="Protein g"
            aria-label="New food protein"
            type="number"
            min={0}
            step="any"
            className="field w-28 flex-1 sm:flex-none"
          />
          <input
            value={draft.kcal}
            onChange={(e) => setDraft({ ...draft, kcal: e.target.value })}
            placeholder="Calories"
            aria-label="New food calories"
            type="number"
            min={0}
            step="any"
            className="field w-28 flex-1 sm:flex-none"
          />
          <Button type="submit" className="h-11!" loading={add.isPending} disabled={!draft.name.trim()}>
            Add food
          </Button>
        </form>
      </div>
    </More>
  );
}
