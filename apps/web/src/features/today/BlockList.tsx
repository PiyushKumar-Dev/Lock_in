import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState, type ReactNode } from 'react';
import type { BlockDto, BlockPatch, BlockStatus, BlockTiming, CategoryDto } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { clock } from '../../lib/dates';
import { EditableNumber, EditableText, TimeInput } from '../../components/ui/Editable';

const STATUS: Array<[BlockStatus, string]> = [
  ['pending', 'To do'],
  ['done', 'Done'],
  ['partial', 'Partly'],
  ['missed', 'Missed'],
];

const statusStyle: Record<BlockStatus, string> = {
  pending: 'border-line text-muted',
  done: 'border-good/40 bg-good/10 text-good',
  partial: 'border-warn/40 bg-warn/10 text-warn',
  missed: 'border-bad/40 bg-bad/10 text-bad',
};

export interface RowActions {
  patch: (id: string, p: BlockPatch) => void;
  start: (id: string) => void;
  insertBelow: (index: number) => void;
  remove: (id: string) => void;
}

function SavedLost({ t }: { t: BlockTiming }) {
  const lost = Math.round(t.lost);
  if (t.status === 'missed' || t.status === 'partial')
    return lost ? <span className="text-bad">−{lost}</span> : <span className="text-muted">0</span>;
  const parts = [];
  if (t.saved != null && t.saved > 0)
    parts.push(
      <span key="s" className="text-good">
        +{t.saved}
      </span>,
    );
  if (t.saved != null && t.saved < 0)
    parts.push(
      <span key="o" className="text-bad" title="Ran over plan">
        {t.saved}
      </span>,
    );
  if (lost)
    parts.push(
      <span key="l" className="text-bad" title={`Started ${t.late} min late`}>
        −{lost}
      </span>,
    );
  if (!parts.length) return <span className="text-muted">{t.saved === 0 ? '0' : ''}</span>;
  return <span className="inline-flex gap-1.5">{parts}</span>;
}

/** The big round tick: one tap marks the block done, another tap takes it back. */
function Tick({ block, onChange }: { block: BlockDto; onChange: (s: BlockStatus) => void }) {
  const done = block.status === 'done';
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={`Mark ${block.title || 'this block'} done`}
      onClick={() => onChange(done ? 'pending' : 'done')}
      className="group grid size-11 shrink-0 place-items-center rounded-full"
    >
      <span
        className={cn(
          'grid size-7 place-items-center rounded-full border-2 transition-[background-color,border-color,scale] group-active:scale-90',
          done && 'border-good bg-good text-surface',
          block.status === 'pending' &&
            'border-muted/50 text-transparent group-hover:border-good group-hover:text-good',
          block.status === 'partial' && 'border-warn text-warn',
          block.status === 'missed' && 'border-bad text-bad',
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d={
              block.status === 'missed'
                ? 'M6 6l12 12M18 6L6 18'
                : block.status === 'partial'
                  ? 'M5 12h14'
                  : 'M5 13l4.5 4.5L19 7'
            }
          />
        </svg>
      </span>
    </button>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p aria-hidden="true" className="px-0.5 text-xs font-medium text-muted">
        {label}
      </p>
      {children}
    </div>
  );
}

const boxed = 'border-line! bg-surface!';

function Row({
  block,
  t,
  index,
  isCurrent,
  categories,
  actions,
}: {
  block: BlockDto;
  t: BlockTiming;
  index: number;
  isCurrent: boolean;
  categories: CategoryDto[];
  actions: RowActions;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: block.id });
  const [open, setOpen] = useState(false);
  const color = categories.find((c) => c.id === block.categoryId)?.color ?? 'var(--line)';
  const p = (patch: BlockPatch) => actions.patch(block.id, patch);
  const name = block.title || 'block';

  return (
    <li
      ref={setNodeRef}
      id={`block-${block.id}`}
      aria-current={isCurrent ? 'time' : undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'relative border-b border-line-2 bg-surface last:border-b-0',
        isDragging && 'z-10 rounded-xl shadow-lg',
        isCurrent && 'bg-flame/10',
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-2 left-0 w-1 rounded-r-full"
        style={{ background: color }}
      />
      <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-1 py-2 pr-2 pl-2.5 lg:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto]">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="grid h-11 w-6 cursor-grab touch-none place-items-center rounded-md text-muted/70 hover:bg-line-2 hover:text-ink active:cursor-grabbing"
          aria-label={`Drag to reorder ${name}`}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
            <circle cx="9" cy="6" r="1.5" />
            <circle cx="15" cy="6" r="1.5" />
            <circle cx="9" cy="12" r="1.5" />
            <circle cx="15" cy="12" r="1.5" />
            <circle cx="9" cy="18" r="1.5" />
            <circle cx="15" cy="18" r="1.5" />
          </svg>
        </button>
        <Tick block={block} onChange={(status) => p({ status })} />

        <div className="min-w-0">
          <EditableText
            value={block.title}
            onCommit={(v) => p({ title: v })}
            label="Block title"
            placeholder="What are you doing?"
            maxLength={120}
            className={cn(
              'h-8 text-base font-semibold',
              block.status === 'done' && 'text-muted',
              block.status === 'missed' && 'text-muted line-through',
            )}
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 text-sm text-muted">
            <span className="whitespace-nowrap">
              {clock(t.start)} – {clock(t.end)}
            </span>
            {isCurrent && (
              <span className="rounded-full bg-flame px-2 py-0.5 text-xs font-semibold text-flame-ink">
                Now
              </span>
            )}
            {t.late > 0 && (
              <span
                className="rounded-full bg-bad/10 px-2 py-0.5 text-xs font-semibold text-bad"
                title={`Planned start ${clock(t.planStart)}`}
              >
                {t.late} min late
              </span>
            )}
            {t.gap > 0 && index > 0 && (
              <span className="rounded-full bg-line-2 px-2 py-0.5 text-xs">{t.gap} min free before</span>
            )}
            {t.gap < 0 && (
              <span className="rounded-full bg-bad/10 px-2 py-0.5 text-xs text-bad">
                overlaps {-t.gap} min
              </span>
            )}
            <span className="text-xs font-semibold">
              <SavedLost t={t} />
            </span>
          </div>
        </div>

        <div className="col-start-3 row-start-2 mt-2 flex flex-wrap items-center gap-2 px-2 lg:col-start-4 lg:row-start-1 lg:mt-0">
          <label className="flex items-center gap-1 text-sm text-muted">
            <EditableNumber
              value={block.plannedMin}
              onCommit={(v) => p({ plannedMin: v })}
              label="Planned minutes"
              className={cn('w-14! shrink-0 text-ink', boxed)}
            />
            min
          </label>
          <select
            aria-label="Status"
            value={block.status}
            onChange={(e) => p({ status: e.target.value as BlockStatus })}
            className={cn('h-9 rounded-md border px-1.5 text-sm font-medium', statusStyle[block.status])}
          >
            {STATUS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <button
            onClick={() => actions.start(block.id)}
            className={cn(
              'h-9 rounded-md border border-line px-2.5 text-sm font-semibold hover:bg-line-2',
              (block.status !== 'pending' || block.startedAt) && 'hidden lg:invisible lg:block',
            )}
            title="I'm starting this block now"
          >
            Start
          </button>
        </div>

        <button
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} details of ${name}`}
          onClick={() => setOpen((o) => !o)}
          className="col-start-4 row-start-1 grid size-10 place-items-center rounded-md text-muted hover:bg-line-2 hover:text-ink lg:col-start-5"
        >
          <svg
            viewBox="0 0 24 24"
            className={cn('size-5 transition-transform', open && 'rotate-180')}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="grid grid-cols-2 gap-3 px-4 pt-1 pb-4 sm:grid-cols-4 lg:pl-[5.5rem]">
          <Detail label="Category">
            <select
              aria-label="Category"
              value={block.categoryId ?? ''}
              onChange={(e) => p({ categoryId: e.target.value || null })}
              className={cn('h-9 w-full rounded-md border px-1.5 text-sm', boxed)}
            >
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Detail>
          <Detail label="Actual minutes">
            <EditableNumber
              value={block.actualMin}
              onCommit={(v) => p({ actualMin: v })}
              label="Actual minutes"
              placeholder="as planned"
              className={cn('text-left!', boxed)}
            />
          </Detail>
          <Detail label="Started at">
            <TimeInput
              value={block.startedAt}
              onCommit={(v) => p({ startedAt: v })}
              label="Actually started at"
              className={boxed}
            />
          </Detail>
          <Detail label="Fixed start">
            <TimeInput
              value={block.fixedStart}
              onCommit={(v) => p({ fixedStart: v })}
              label="Fixed start"
              className={boxed}
            />
          </Detail>
          <div className="col-span-full">
            <Detail label="Notes">
              <EditableText
                value={block.notes}
                onCommit={(v) => p({ notes: v })}
                label="Notes"
                placeholder="Anything to remember for this block"
                maxLength={1000}
                className={boxed}
              />
            </Detail>
          </div>
          <div className="col-span-full flex flex-wrap gap-2">
            <button
              onClick={() => actions.insertBelow(index)}
              className="h-9 rounded-md border border-line px-3 text-sm font-medium hover:bg-line-2"
            >
              Add a block below
            </button>
            <button
              onClick={() => actions.remove(block.id)}
              className="h-9 rounded-md px-3 text-sm font-medium text-bad hover:bg-bad/10"
            >
              Delete block
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function BlockList({
  blocks,
  timings,
  currentIndex,
  categories,
  actions,
  onReorder,
}: {
  blocks: BlockDto[];
  timings: BlockTiming[];
  currentIndex: number;
  categories: CategoryDto[];
  actions: RowActions;
  onReorder: (ids: string[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = blocks.map((b) => b.id);
    onReorder(arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
        <ol aria-label="Blocks" className="overflow-hidden rounded-2xl border border-line bg-surface">
          {blocks.map((b, i) => (
            <Row
              key={b.id}
              block={b}
              t={timings[i]!}
              index={i}
              isCurrent={i === currentIndex}
              categories={categories}
              actions={actions}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
