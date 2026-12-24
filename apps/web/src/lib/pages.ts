import type { HideablePage, MeDto } from '@lockin/shared';

/** Whether this person took a page out of their menu. (An offline copy saved by an older version has no list.) */
export const isHidden = (user: MeDto | null | undefined, page: HideablePage) =>
  user?.settings.hiddenPages?.includes(page) ?? false;
