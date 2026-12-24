import { cn } from '../../lib/cn';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** A round picture, or the person's initials on a brand-coloured circle when they have none. */
export function Avatar({
  name,
  url,
  size = 'md',
}: {
  name: string;
  url: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const box = size === 'sm' ? 'size-8 text-xs' : size === 'lg' ? 'size-16 text-xl' : 'size-10 text-sm';
  return url ? (
    <img src={url} alt="" className={cn('shrink-0 rounded-full object-cover', box)} />
  ) : (
    <span
      aria-hidden="true"
      className={cn('grid shrink-0 place-items-center rounded-full bg-brand font-semibold text-white', box)}
    >
      {initials(name)}
    </span>
  );
}
