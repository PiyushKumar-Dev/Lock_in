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
import type { BlockDto, BlockPatch, BlockStatus, BlockTiming, CategoryDto } from '@lockin/shared';
import { cn } from '../../lib/cn';
import { clock } from '../../lib/dates';
import { EditableNumber, EditableText, TimeInput } from '../../components/ui/Editable';

const STATUS: Array<[BlockStatus, string]> = [
  ['pending', '–'],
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
  const color = categories.find((c) => c.id === block.categoryId)?.color ?? 'var(--line)';
  const p = (patch: BlockPatch) => actions.patch(block.id, patch);

  return (
    <tr
      ref={setNodeRef}
      id={`block-${block.id}`}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        boxShadow: `inset 3px 0 0 ${color}`,
      }}
      className={cn(
        'border-b border-line-2 align-top',
        isDragging && 'relative z-10 bg-surface shadow-md',
        isCurrent && 'bg-gold/10',
        block.status === 'missed' && 'opacity-80',
      )}
    >
      <td className="w-8 py-2 pl-2">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="grid size-8 cursor-grab place-items-center rounded-md text-muted hover:bg-line-2 active:cursor-grabbing"
          aria-label={`Drag to reorder ${block.title || 'block'}`}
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
      </td>
      <td className="w-28 py-2">
        <select
          aria-label="Status"
          value={block.status}
          onChange={(e) => p({ status: e.target.value as BlockStatus })}
          className={cn('h-9 w-full rounded-md border px-2 text-sm font-medium', statusStyle[block.status])}
        >
          {STATUS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </td>
      <td className="w-40 py-2 text-sm">
        <div className="px-1 font-medium tabular-nums">
          {clock(t.start)} <span className="text-muted">– {clock(t.end)}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-1 px-1">
          {t.late > 0 && (
            <span
              className="rounded bg-bad/10 px-1.5 py-0.5 text-xs font-semibold text-bad"
              title={`Planned start ${clock(t.planStart)}`}
            >
              {t.late} min late
            </span>
          )}
          {t.gap > 0 && index > 0 && (
            <span className="rounded bg-line-2 px-1.5 py-0.5 text-xs text-muted">
              {t.gap} min free before
            </span>
          )}
          {t.gap < 0 && (
            <span className="rounded bg-bad/10 px-1.5 py-0.5 text-xs text-bad">overlaps {-t.gap} min</span>
          )}
        </div>
        <label className="mt-1 flex items-center gap-1 px-1 text-xs text-muted">
          Started
          <TimeInput
            value={block.startedAt}
            onCommit={(v) => p({ startedAt: v })}
            label="Actually started at"
            className="h-7 px-1 text-xs"
          />
        </label>
      </td>
      <td className="min-w-48 py-2">
        <EditableText
          value={block.title}
          onCommit={(v) => p({ title: v })}
          label="Block title"
          placeholder="What are you doing?"
          maxLength={120}
          className="font-medium"
        />
        <EditableText
          value={block.notes}
          onCommit={(v) => p({ notes: v })}
          label="Notes"
          placeholder="Notes"
          maxLength={1000}
          className="h-8 text-xs text-muted"
        />
      </td>
      <td className="w-36 py-2">
        <select
          aria-label="Category"
          value={block.categoryId ?? ''}
          onChange={(e) => p({ categoryId: e.target.value || null })}
          className="h-9 w-full rounded-md border border-transparent bg-transparent px-1 text-sm hover:border-line"
        >
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </td>
      <td className="w-20 py-2">
        <EditableNumber
          value={block.plannedMin}
          onCommit={(v) => p({ plannedMin: v })}
          label="Planned minutes"
        />
      </td>
      <td className="w-20 py-2">
        <EditableNumber
          value={block.actualMin}
          onCommit={(v) => p({ actualMin: v })}
          label="Actual minutes"
          placeholder="–"
        />
      </td>
      <td className="w-28 py-2">
        <TimeInput value={block.fixedStart} onCommit={(v) => p({ fixedStart: v })} label="Fixed start" />
      </td>
      <td className="w-20 py-2 pr-2 text-right text-sm font-semibold tabular-nums">
        <SavedLost t={t} />
      </td>
      <td className="w-36 py-2 pr-2">
        <div className="flex justify-end gap-1">
          <button
            onClick={() => actions.start(block.id)}
            className="h-8 rounded-md border border-line px-2 text-xs font-semibold hover:bg-line-2"
            title="I'm starting this block now"
          >
            Start
          </button>
          <button
            onClick={() => actions.insertBelow(index)}
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-line-2"
            aria-label="Add a block below"
            title="Add a block below"
          >
            +
          </button>
          <button
            onClick={() => actions.remove(block.id)}
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-bad/10 hover:text-bad"
            aria-label="Delete block"
            title="Delete"
          >
            ×
          </button>
        </div>
      </td>
    </tr>
  );
}

export function BlockTable({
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
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-xs font-medium text-muted">
              <th className="py-2 pl-2">
                <span className="sr-only">Order</span>
              </th>
              <th className="py-2">Status</th>
              <th className="py-2 px-1">Time</th>
              <th className="py-2 px-2">Block</th>
              <th className="py-2 px-1">Category</th>
              <th className="py-2 px-2 text-right">Planned</th>
              <th className="py-2 px-2 text-right">Actual</th>
              <th className="py-2 px-2">Fixed start</th>
              <th className="py-2 pr-2 text-right">Saved / lost</th>
              <th className="py-2 pr-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
            <tbody>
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
            </tbody>
          </SortableContext>
        </table>
      </DndContext>
    </div>
  );
}
