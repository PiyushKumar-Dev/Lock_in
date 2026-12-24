import { Router } from 'express';
import { leaderboardQuery, type LeaderboardDto, type LeaderboardQuery } from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { uid } from '../../lib/http.js';
import { User } from '../../models/User.js';
import { getBoard } from './service.js';

const PAGE = 50;

export function leaderboardsRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', validate({ query: leaderboardQuery }), async (req, res) => {
    const me = uid(req);
    const q = req.validated!.query as Required<Pick<LeaderboardQuery, 'scope' | 'period'>> & LeaderboardQuery;
    const u = await User.findById(me, { emailVerified: 1, privacy: 1, country: 1 }).lean();
    const country = u?.country ?? undefined;
    const board = await getBoard(me, q.scope, q.period, q.scope === 'country' ? country : q.groupId);
    const start = Number(q.cursor ?? 0);
    const strip = ({ userId, ...row }: (typeof board.rows)[number]) => ({ ...row, me: userId === me });
    const mine = board.rows.find((x) => x.userId === me);
    let notListed: LeaderboardDto['notListed'] = null;
    if (!mine) {
      const open = q.scope === 'global' || q.scope === 'country';
      if (q.scope === 'country' && !country) notListed = 'no_country';
      else if (!u?.emailVerified) notListed = 'unverified';
      else if (open && u.privacy?.profile !== 'public') notListed = 'not_public';
    }
    const dto: LeaderboardDto = {
      scope: q.scope,
      period: q.period,
      groupId: q.groupId ?? null,
      country: q.scope === 'country' ? (country ?? null) : null,
      rows: board.rows.slice(start, start + PAGE).map(strip),
      me: mine ? strip(mine) : null,
      notListed,
      total: board.rows.length,
      nextCursor: start + PAGE < board.rows.length ? String(start + PAGE) : null,
      updatedAt: board.updatedAt,
    };
    res.json(dto);
  });

  return r;
}
