import { useState } from 'react';
import type { CategoryDto } from '@lockin/shared';
import { Button } from '../../components/ui/Button';
import { IconPicker } from './IconPicker';
import { colorAt } from './look';
import { useCategories } from './useCategories';

/** Name + icon, nothing else: the colour is chosen for you and can be changed on the category's page. */
export function AddCategory({
  onAdded,
  onCancel,
  autoFocus,
}: {
  onAdded?: (c: CategoryDto) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const { items, add } = useCategories();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel?.();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || add.isPending) return;
        add.mutate(
          { name, icon },
          {
            onSuccess: (c) => {
              setName('');
              setIcon('');
              onAdded?.(c);
            },
          },
        );
      }}
    >
      <IconPicker icon={icon} color={colorAt(items.length)} label="Choose an icon" onPick={setIcon} />
      <input
        autoFocus={autoFocus}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={30}
        aria-label="New category name"
        placeholder="e.g. Painting"
        className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm"
      />
      <Button type="submit" loading={add.isPending} disabled={!name.trim()}>
        Add
      </Button>
      {onCancel && (
        <Button variant="ghost" onClick={onCancel} type="button">
          Cancel
        </Button>
      )}
    </form>
  );
}
