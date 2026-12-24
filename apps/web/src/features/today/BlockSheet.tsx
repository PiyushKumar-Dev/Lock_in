import { useState, type ReactNode } from 'react';
import type { BlockDto, BlockPatch, BlockStatus, BlockTiming, CategoryDto } from '@lockin/shared';
import { Button } from '../../components/ui/Button';
import { Chips, type Option } from '../../components/ui/Choice';
import { EditableNumber, EditableText, TimeInput } from '../../components/ui/Editable';
import { Icon } from '../../components/ui/Icon';
import { Sheet } from '../../components/ui/Sheet';

const LENGTHS: Option<number>[] = [15, 30, 45, 60, 90, 120].map((m) => ({
  value: m,
  label: m < 120 ? `${m}` : '2 h',
  name: `${m} minutes`,
}));
const STATUS: Option<BlockStatus>[] = [
  { value: 'pending', label: 'To do' },
  { value: 'done', label: 'Done' },
  { value: 'partial', label: 'Partly' },
  { value: 'missed', label: 'Missed' },
];

const box = 'field h-11! rounded-xl!';

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p aria-hidden="true" className="text-sm font-bold text-muted">
        {label}
      </p>
      {children}
    </div>
  );
}

/** What happened to the minutes, in words. Empty while there is nothing to say. */
function TimeNote({ t }: { t: BlockTiming }) {
  const parts = [
    t.late > 0 && `Started ${t.late} min late`,
    t.saved != null && t.saved > 0 && `${t.saved} min saved`,
    t.saved != null && t.saved < 0 && `ran ${-t.saved} min over`,
    Math.round(t.lost) > 0 && `${Math.round(t.lost)} min lost`,
  ].filter(Boolean);
  return parts.length ? <p className="text-sm text-muted">{parts.join(', ')}.</p> : null;
}

/** Everything about one block. Changes save as you make them. */
export function BlockSheet({
  block,
  timing,
  categories,
  onPatch,
  onRemove,
  onLockIn,
  onClose,
}: {
  block: BlockDto;
  timing: BlockTiming;
  categories: readonly CategoryDto[];
  onPatch: (p: BlockPatch) => void;
  onRemove: () => void;
  /** Only on today, for a block that is still open. */
  onLockIn?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState(block.notes !== '');
  const worked = block.status === 'done' || block.status === 'partial';
  return (
    <Sheet title={block.title || 'New block'} onClose={onClose}>
      <div className="space-y-5">
        {onLockIn && (
          <Button full className="h-12! text-base!" onClick={onLockIn}>
            Lock in on this
          </Button>
        )}

        <Part label="What">
          <EditableText
            value={block.title}
            onCommit={(title) => onPatch({ title })}
            label="Block title"
            placeholder="What are you doing?"
            maxLength={120}
            className={box}
          />
        </Part>

        <Part label="How long, in minutes">
          <div className="flex flex-wrap items-center gap-2">
            <Chips
              label="Planned length"
              options={LENGTHS}
              value={block.plannedMin}
              onChange={(plannedMin) => onPatch({ plannedMin })}
            />
            <EditableNumber
              value={block.plannedMin}
              onCommit={(plannedMin) => onPatch({ plannedMin })}
              label="Planned minutes"
              className={`${box} w-20!`}
            />
          </div>
        </Part>

        <div className="grid grid-cols-2 gap-3">
          <Part label="Clock time, if it has one">
            <TimeInput
              value={block.fixedStart}
              onCommit={(fixedStart) => onPatch({ fixedStart })}
              label="Clock time"
              className={box}
            />
          </Part>
          <Part label="Section">
            <select
              aria-label="Section"
              value={block.categoryId ?? ''}
              onChange={(e) => onPatch({ categoryId: e.target.value || null })}
              className={`${box} w-full`}
            >
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Part>
        </div>

        <Part label="How did it go?">
          <Chips
            label="Status"
            options={STATUS}
            value={block.status}
            onChange={(status) => onPatch({ status })}
          />
          {worked && (
            <label className="flex items-center gap-2 pt-1 text-[15px]">
              It really took
              <EditableNumber
                value={block.actualMin}
                onCommit={(actualMin) => onPatch({ actualMin })}
                label="Actual minutes"
                placeholder={String(block.plannedMin ?? '')}
                className={`${box} w-20!`}
              />
              min
            </label>
          )}
          <TimeNote t={timing} />
        </Part>

        {notes ? (
          <Part label="Notes">
            <EditableText
              value={block.notes}
              onCommit={(v) => onPatch({ notes: v })}
              label="Notes"
              placeholder="Anything to remember for this block"
              maxLength={1000}
              className={box}
            />
          </Part>
        ) : null}

        <div className="flex items-center justify-between border-t-2 border-line-2 pt-3">
          {notes ? (
            <span />
          ) : (
            <Button variant="ghost" className="-ml-3" onClick={() => setNotes(true)}>
              Add a note
            </Button>
          )}
          <Button
            variant="ghost"
            className="-mr-3 text-bad!"
            onClick={() => {
              onRemove();
              onClose();
            }}
          >
            <Icon name="trash" className="size-4.5" />
            Delete block
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
