import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { UserCardDto } from '@lockin/shared';
import { Avatar } from '../../components/social/Avatar';

/** One person in a list: their lock or picture, name (links to their profile), extra info and buttons. */
export function PersonRow({
  user,
  meta,
  actions,
}: {
  user: UserCardDto;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
      <Link to={`/u/${user.username}`} className="group flex min-w-0 flex-1 basis-44 items-center gap-3.5">
        <Avatar name={user.displayName} url={user.avatarUrl} lock={user.lock} />
        <span className="min-w-0">
          <span className="block truncate text-[17px] leading-snug font-bold group-hover:underline">
            {user.displayName}
          </span>
          <span className="block truncate text-[15px] text-muted">{meta ?? `@${user.username}`}</span>
        </span>
      </Link>
      {actions && <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>}
    </li>
  );
}
