import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { CategoryIcon } from './CategoryIcon';
import { ICONS } from './look';

/** A button showing the current icon; opens a grid of icons to choose from. */
export function IconPicker({
  icon,
  color,
  label,
  onPick,
}: {
  icon: string;
  color: string;
  label: string;
  onPick: (icon: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const pick = (i: string) => {
    onPick(i);
    setOpen(false);
  };
  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-11 shrink-0 place-items-center rounded-[0.875rem] border-2 border-line bg-surface text-xl hover:border-steel"
      >
        <CategoryIcon icon={icon} color={color} />
      </button>
      {open && (
        <div
          role="group"
          aria-label="Icons"
          className="absolute left-0 z-20 mt-1.5 grid max-h-64 w-60 grid-cols-5 gap-1 overflow-y-auto rounded-2xl border-2 border-line bg-surface p-2 shadow-lg"
        >
          {['', ...ICONS].map((i) => (
            <button
              key={i || 'none'}
              type="button"
              aria-label={i || 'No icon, just the colour'}
              aria-pressed={i === icon}
              onClick={() => pick(i)}
              className={cn(
                'grid size-10 place-items-center rounded-xl text-xl hover:bg-line-2',
                i === icon && 'bg-accent-soft ring-2 ring-accent-edge ring-inset',
              )}
            >
              <CategoryIcon icon={i} color={color} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
