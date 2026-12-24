import { Router } from 'express';
import {
  lockEarned,
  mainGoalPut,
  onboardingInput,
  privacyPatch,
  profilePatch,
  settingsPatch,
  type About,
  type MainGoalPut,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { uid } from '../../lib/http.js';
import { User } from '../../models/User.js';
import { toMeDto } from '../auth/dto.js';
import { refreshStreak } from '../scores/service.js';
import { shownBestStreak } from '../../lib/streak.js';
import { addEvent } from '../activity/service.js';
import { ensureCategories, type WantedCategory } from '../categories/service.js';
import { clearLeaderboardCache } from '../leaderboards/service.js';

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
    const before = await User.findById(userId, { settings: 1, timezone: 1, stats: 1 }).lean();
    if (!before) throw notFound('Account not found');
    const { lock, streakAt } = req.body;
    if (lock && !lockEarned(lock, shownBestStreak(before.stats)))
      throw badRequest('You have not earned that lock yet');
    await User.updateOne({ _id: userId }, { $set: dotted('settings', req.body) }, { runValidators: true });
    if (lock) clearLeaderboardCache(); // your lock is part of your row there
    if (streakAt && streakAt !== before.settings?.streakAt)
      await refreshStreak(userId, before.timezone, streakAt);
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
      about?: About;
      categories?: WantedCategory[];
      hiddenPages?: string[];
    };
    const set: Record<string, unknown> = { onboardedAt: new Date() };
    if (b.dayStart) set['settings.dayStart'] = b.dayStart;
    if (b.streakAt) set['settings.streakAt'] = b.streakAt;
    if (b.profile) set['privacy.profile'] = b.profile;
    if (b.about) set.about = b.about;
    if (b.hiddenPages) set['settings.hiddenPages'] = b.hiddenPages;
    if (b.mainGoal) set.mainGoal = goalDoc(b.mainGoal);
    const u = await User.findByIdAndUpdate(
      userId,
      { $set: set },
      { returnDocument: 'after', runValidators: true },
    );
    if (!u) throw notFound('Account not found');
    if (b.categories?.length) await ensureCategories(userId, b.categories);
    res.json(await me(userId));
  });

  return r;
}
