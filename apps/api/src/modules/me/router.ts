import { Router } from 'express';
import {
  mainGoalPut,
  nowIn,
  onboardingInput,
  privacyPatch,
  profilePatch,
  settingsPatch,
  starterByKey,
  type MainGoalPut,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { uid } from '../../lib/http.js';
import { User } from '../../models/User.js';
import { Day } from '../../models/Day.js';
import { toMeDto } from '../auth/dto.js';
import { refreshStreak, rescoreAll } from '../scores/service.js';
import { addEvent } from '../activity/service.js';
import { clearLeaderboardCache } from '../leaderboards/service.js';
import { applyTemplate } from '../days/service.js';

/** Turns { a: 1 } into { 'prefix.a': 1 } so a partial update never wipes sibling fields. */
const dotted = (prefix: string, o: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(o)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [`${prefix}.${k}`, v]),
  );

async function me(userId: string) {
  const u = await User.findById(userId);
  if (!u) throw notFound('Account not found');
  return toMeDto(u);
}

const goalDoc = (g: MainGoalPut) => ({ ...g, done: false, doneAt: null });

/** /me: your own profile, settings, privacy, main goal and onboarding. (Password change lives under /auth.) */
export function meRouter() {
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    res.json(await me(uid(req)));
  });

  r.patch('/', validate({ body: profilePatch }), async (req, res) => {
    const userId = uid(req);
    const before = await User.findById(userId, { timezone: 1, settings: 1 }).lean();
    if (!before) throw notFound('Account not found');
    await User.updateOne({ _id: userId }, { $set: req.body }, { runValidators: true });
    if ('country' in req.body) clearLeaderboardCache();
    // "Today" moves with the time zone, which changes which day the streak counts up to.
    if (req.body.timezone && req.body.timezone !== before.timezone)
      await refreshStreak(userId, req.body.timezone, before.settings?.streakAt ?? 60);
    res.json(await me(userId));
  });

  r.patch('/settings', validate({ body: settingsPatch }), async (req, res) => {
    const userId = uid(req);
    const before = await User.findById(userId, { settings: 1, timezone: 1 }).lean();
    if (!before) throw notFound('Account not found');
    await User.updateOne({ _id: userId }, { $set: dotted('settings', req.body) }, { runValidators: true });
    if (req.body.dayStart && req.body.dayStart !== before.settings?.dayStart) {
      // The day start moves every unfixed block, which can change late minutes and so past scores.
      await rescoreAll(userId);
    } else if (req.body.streakAt && req.body.streakAt !== before.settings?.streakAt) {
      await refreshStreak(userId, before.timezone, req.body.streakAt);
    }
    res.json(await me(userId));
  });

  r.patch('/privacy', validate({ body: privacyPatch }), async (req, res) => {
    await User.updateOne({ _id: uid(req) }, { $set: dotted('privacy', req.body) }, { runValidators: true });
    // Boards are cached for a minute; someone who just went private must not linger on them.
    clearLeaderboardCache();
    res.json(await me(uid(req)));
  });

  r.put('/main-goal', validate({ body: mainGoalPut }), async (req, res) => {
    const userId = uid(req);
    const u = await User.findById(userId, { mainGoal: 1 }).lean();
    // Editing the wording keeps an achieved goal achieved; only a new title starts it over.
    const keep = u?.mainGoal && u.mainGoal.title === req.body.title;
    await User.updateOne(
      { _id: userId },
      keep
        ? { $set: { 'mainGoal.targetDate': req.body.targetDate, 'mainGoal.company': req.body.company } }
        : { $set: { mainGoal: goalDoc(req.body) } },
      { runValidators: true },
    );
    res.json(await me(userId));
  });

  r.post('/main-goal/achieve', async (req, res) => {
    const userId = uid(req);
    const ok = await User.updateOne(
      { _id: userId, mainGoal: { $ne: null } },
      { $set: { 'mainGoal.done': true, 'mainGoal.doneAt': new Date() } },
    );
    if (!ok.matchedCount) throw badRequest('Set a main goal first');
    const g = (await User.findById(userId, { mainGoal: 1 }).lean())?.mainGoal;
    if (g)
      await addEvent(
        userId,
        'goal_achieved',
        { title: g.title, company: g.company ?? null },
        { dedupeKey: `goal:${userId}:${g.title.toLowerCase()}` },
      );
    res.json(await me(userId));
  });

  r.post('/main-goal/reopen', async (req, res) => {
    await User.updateOne(
      { _id: uid(req), mainGoal: { $ne: null } },
      { $set: { 'mainGoal.done': false, 'mainGoal.doneAt': null } },
    );
    res.json(await me(uid(req)));
  });

  r.delete('/main-goal', async (req, res) => {
    await User.updateOne({ _id: uid(req) }, { $set: { mainGoal: null } });
    res.json(await me(uid(req)));
  });

  /** The first-run wizard. Every field is optional; finishing it marks you onboarded. */
  r.post('/onboarding', validate({ body: onboardingInput }), async (req, res) => {
    const userId = uid(req);
    const b = req.body as {
      dayStart?: string;
      streakAt?: number;
      mainGoal?: MainGoalPut | null;
      profile?: string;
      starter?: string | null;
    };
    if (b.starter && !starterByKey(b.starter)) throw badRequest('Unknown starter template');
    const set: Record<string, unknown> = { onboardedAt: new Date() };
    if (b.dayStart) set['settings.dayStart'] = b.dayStart;
    if (b.streakAt) set['settings.streakAt'] = b.streakAt;
    if (b.profile) set['privacy.profile'] = b.profile;
    if (b.mainGoal) set.mainGoal = goalDoc(b.mainGoal);
    const u = await User.findByIdAndUpdate(
      userId,
      { $set: set },
      { returnDocument: 'after', runValidators: true },
    );
    if (!u) throw notFound('Account not found');
    if (b.starter) {
      const today = nowIn(u.timezone).date;
      const existing = await Day.findOne({ userId, date: today }, { blocks: 1 }).lean();
      if (!existing?.blocks?.length)
        await applyTemplate(userId, today, { starter: b.starter, mode: 'replace' });
    }
    res.json(await me(userId));
  });

  return r;
}
