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
import type { BlockDto } from '@lockin/shared';
import { cn } from '../../lib/cn';

function Item({ block }: { block: BlockDto }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('relative', isDragging && 'z-10')}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${block.title || 'block'}`}
        className={cn(
          'flex h-14 w-full cursor-grab touch-none items-center gap-3 rounded-2xl border-2 border-line bg-surface px-3 text-left active:cursor-grabbing',
          isDragging && 'border-ink shadow-lg',
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5 shrink-0 text-muted"
          fill="currentColor"
          aria-hidden="true"
        >
          {[6, 12, 18].flatMap((y) =>
            [8.5, 15.5].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" />),
          )}
        </svg>
        <span className="min-w-0 flex-1 truncate font-bold">{block.title || 'Untitled block'}</span>
        <span className="text-sm text-muted">{block.plannedMin ?? 0} min</span>
      </button>
    </li>
  );
}

/** The plan as a list to drag into order. Loaded only when somebody rearranges, to keep Today light. */
export default function ArrangeList({
  blocks,
  onReorder,
}: {
  blocks: readonly BlockDto[];
  onReorder: (ids: string[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = blocks.map((b) => b.id);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol aria-label="Drag into order" className="space-y-2">
          {blocks.map((b) => (
            <Item key={b.id} block={b} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
