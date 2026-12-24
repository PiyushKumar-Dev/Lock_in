import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { UserCardDto } from '@lockin/shared';
import { Avatar } from '../../components/social/Avatar';

/** One person in a list: picture, name, @username (links to their profile), extra info and buttons. */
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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <Avatar name={user.displayName} url={user.avatarUrl} />
      <div className="min-w-0 flex-1 basis-40">
        <Link to={`/u/${user.username}`} className="block truncate font-medium hover:underline">
          {user.displayName}
        </Link>
        <p className="text-sm break-words text-muted">
          @{user.username}
          {meta && <> · {meta}</>}
        </p>
      </div>
      {actions && <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>}
    </li>
  );
}
