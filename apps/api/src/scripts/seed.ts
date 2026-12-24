/* eslint-disable no-console -- a command-line script reports its result on the console */
/**
 * Demo data for trying Lock-in locally (step 7). Run with the API already running:
 *
 *   npm run seed            (from the repo root, or inside apps/api)
 *
 * Creates ONE demo account plus TEN made-up people, all with generic names and generic example plans
 * from the sample plans (nobody's real data):
 *   - demo@example.com / username "demo": 30 days of plans and scores, a few tasks, a main goal,
 *     five friends, and owner of the group "Demo study group".
 *   - ten sample people (sample_*@example.com) with 30 days each, at different consistency levels,
 *     all members of the demo group.
 * Then the hourly job runs once, so the feed has 100% days and streak milestones.
 *
 * Running it again first deletes everything these eleven accounts own, so it always starts clean.
 * It refuses to run with NODE_ENV=production. The password is DEMO_PASSWORD from .env, or the
 * development default printed at the end.
 */
import { Types } from 'mongoose';
import { addDays, nowIn } from '@lockin/shared';
import { SAMPLE_COLORS, SAMPLE_PLANS, type SamplePlan } from './samplePlans.js';
import { connectDb, disconnectDb } from '../db/connect.js';
import { hashPassword } from '../lib/password.js';
import { User, userDataModels } from '../models/registry.js';
import { Day } from '../models/Day.js';
import { Task } from '../models/Task.js';
import { Friendship, pairKey } from '../models/Friendship.js';
import { Group } from '../models/Group.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AuthToken } from '../models/AuthToken.js';
import { ensureCategories } from '../modules/categories/service.js';
import { recomputeDay, refreshStreak } from '../modules/scores/service.js';
import { removeSocial } from '../modules/social/cleanup.js';
import { runTick } from '../jobs/tick.js';
import '../modules/tasks/service.js'; // registers the task loader, so tasks count in day scores

const DAYS = 30;
const TZ = 'Asia/Kolkata';
const PASSWORD = process.env.DEMO_PASSWORD || 'demo-password-123';

/** Generic made-up people. `rate` = how often a block gets done; `skip` = how often a day is skipped. */
const PEOPLE = [
  {
    username: 'demo',
    displayName: 'Demo Student',
    rate: 0.82,
    skip: 0.08,
    plan: 'student-library',
    lock: 'tiger',
  },
  {
    username: 'sample_aarav',
    displayName: 'Aarav Mehta',
    rate: 0.9,
    skip: 0.05,
    plan: 'student-library',
    lock: 'galaxy',
  },
  {
    username: 'sample_diya',
    displayName: 'Diya Nair',
    rate: 0.86,
    skip: 0.1,
    plan: 'exam-day',
    lock: 'lava',
  },
  {
    username: 'sample_kabir',
    displayName: 'Kabir Shah',
    rate: 0.75,
    skip: 0.12,
    plan: 'work-day',
    lock: 'mint',
  },
  {
    username: 'sample_meera',
    displayName: 'Meera Iyer',
    rate: 0.95,
    skip: 0.03,
    plan: 'student-library',
    lock: 'sky',
  },
  {
    username: 'sample_rohan',
    displayName: 'Rohan Das',
    rate: 0.6,
    skip: 0.2,
    plan: 'work-day',
    lock: 'tiger',
  },
  {
    username: 'sample_sara',
    displayName: 'Sara Khan',
    rate: 0.8,
    skip: 0.15,
    plan: 'exam-day',
    lock: 'bubblegum',
  },
  {
    username: 'sample_vikram',
    displayName: 'Vikram Rao',
    rate: 0.7,
    skip: 0.25,
    plan: 'work-day',
    lock: 'brass',
  },
  {
    username: 'sample_anya',
    displayName: 'Anya Gupta',
    rate: 0.88,
    skip: 0.06,
    plan: 'student-library',
    lock: 'lava',
  },
  {
    username: 'sample_ishaan',
    displayName: 'Ishaan Verma',
    rate: 0.55,
    skip: 0.3,
    plan: 'work-day',
    lock: 'sky',
  },
  {
    username: 'sample_zoya',
    displayName: 'Zoya Ali',
    rate: 0.92,
    skip: 0.08,
    plan: 'exam-day',
    lock: 'galaxy',
  },
] as const;
const ABOUT = {
  'student-library': { role: 'student', focus: 'College' },
  'exam-day': { role: 'student', focus: 'Board exams' },
  'work-day': { role: 'employee', focus: 'Learning a new skill' },
} as const;
const emailOf = (username: string) => `${username.replace('_', '.')}@example.com`;

/** Same numbers every run (so screenshots and demos are repeatable). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

async function wipe(ids: Types.ObjectId[]) {
  for (const userId of ids) {
    await Promise.all([
      ...userDataModels.map(([, M]) => M.deleteMany({ userId })),
      RefreshToken.deleteMany({ userId }),
      AuthToken.deleteMany({ userId }),
      removeSocial(String(userId)),
    ]);
  }
  await User.deleteMany({ _id: { $in: ids } });
}

async function makeDay(
  userId: string,
  date: string,
  tpl: SamplePlan,
  cats: Map<string, string>,
  rand: () => number,
  rate: number,
  isToday: boolean,
) {
  // Leave out the "Sleep" block so a day's score reflects the waking plan.
  const plan = tpl.blocks.filter((b) => b.title !== 'Sleep');
  const blocks = plan.map((b, i) => {
    let status: 'pending' | 'done' | 'partial' | 'missed' = 'pending';
    if (!isToday || i < plan.length / 2) {
      const r = rand();
      status = r < rate ? 'done' : r < rate + (1 - rate) / 2 ? 'partial' : 'missed';
    }
    return {
      _id: new Types.ObjectId(),
      title: b.title,
      categoryId: cats.get(b.category.toLowerCase()) ?? null,
      plannedMin: b.plannedMin,
      actualMin: status === 'partial' ? Math.round(b.plannedMin / 2) : null,
      fixedStart: b.fixedStart ?? null,
      startedAt: null,
      status,
      notes: '',
      position: i,
    };
  });
  await Day.updateOne({ userId, date }, { $set: { userId, date, notes: '', blocks } }, { upsert: true });
  await recomputeDay(userId, date, { skipStreak: true });
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('The demo seed never runs in production.');
  let uri = process.env.MONGODB_URI ?? 'memory';
  // MONGODB_URI=memory: the dev database is started by the running API on port 27018.
  if (uri === 'memory') uri = 'mongodb://127.0.0.1:27018/lockin';
  await connectDb(uri);

  const old = await User.find({ email: { $in: PEOPLE.map((p) => emailOf(p.username)) } }, { _id: 1 }).lean();
  await wipe(old.map((u) => u._id));

  const passwordHash = await hashPassword(PASSWORD);
  const today = nowIn(TZ).date;
  const joined = new Date(Date.now() - (DAYS + 1) * 86_400_000);
  const ids: string[] = [];

  for (const [n, p] of PEOPLE.entries()) {
    const user = await User.create({
      email: emailOf(p.username),
      username: p.username,
      displayName: p.displayName,
      passwordHash,
      timezone: TZ,
      emailVerified: true,
      onboardedAt: joined,
      settings: { lock: p.lock },
      privacy: { profile: n === 0 ? 'friends' : 'public' },
      country: n % 4 === 3 ? 'NP' : 'IN',
      about: ABOUT[p.plan],
      bio: n === 0 ? 'Demo account. Everything here is sample data.' : 'Sample person for the demo.',
    });
    // createdAt is managed by Mongoose, so set "joined a month ago" directly in the collection.
    await User.collection.updateOne({ _id: user._id }, { $set: { createdAt: joined } });
    const id = String(user._id);
    ids.push(id);

    const tpl = SAMPLE_PLANS.find((t) => t.key === p.plan)!;
    const cats = await ensureCategories(
      id,
      [...new Set(tpl.blocks.map((b) => b.category))].map((name) => ({
        name,
        color: SAMPLE_COLORS[name] ?? '#64748b',
      })),
    );
    const rand = rng(1000 + n * 77);
    for (let i = DAYS; i >= 0; i--) {
      if (i > 0 && rand() < p.skip) continue;
      await makeDay(id, addDays(today, -i), tpl, cats, rand, p.rate, i === 0);
    }
    await refreshStreak(id, TZ, 60);
  }

  const [demo, ...others] = ids.map((id) => new Types.ObjectId(id));
  // Demo extras: a main goal and a few generic tasks.
  await User.updateOne(
    { _id: demo },
    {
      $set: {
        mainGoal: {
          title: 'Finish the online course',
          targetDate: addDays(today, 21),
          done: false,
          company: null,
        },
      },
    },
  );
  await Task.insertMany(
    [
      ['Read chapter 4', 'day', today],
      ['Submit the weekly assignment', 'week', addDays(today, 2)],
      ['Book a library slot', 'day', today],
      ['Review last month’s notes', 'month', null],
    ].map(([title, scope, due], i) => ({
      userId: demo,
      title,
      scope,
      due,
      priority: ((i % 3) + 1) as 1 | 2 | 3,
    })),
  );
  await recomputeDay(String(demo), today); // today's tasks count in its score

  // Five friends, two waiting requests (one in, one out).
  const now = new Date();
  const friend = (a: Types.ObjectId, b: Types.ObjectId, status: 'accepted' | 'pending') =>
    Friendship.create({
      pair: pairKey(String(a), String(b)),
      requester: a,
      addressee: b,
      status,
      acceptedAt: status === 'accepted' ? now : null,
    });
  for (const o of others.slice(0, 5)) await friend(demo!, o, 'accepted');
  await friend(others[5]!, demo!, 'pending');
  await friend(demo!, others[6]!, 'pending');

  await Group.create({
    name: 'Demo study group',
    description: 'Sample group: everyone here is made up.',
    ownerId: demo,
    inviteCode: 'DEMO42',
    members: [demo!, ...others].map((userId, i) => ({
      userId,
      role: i === 0 ? 'owner' : 'member',
      joinedAt: joined,
    })),
  });

  // Finalise yesterday for everyone: creates 100% day and streak milestone events for the feed.
  await User.updateMany(
    { _id: { $in: [demo, ...others] } },
    { $set: { 'stats.lastFinalised': addDays(today, -8) } },
  );
  const tick = await runTick();

  console.log(
    `\nDemo data ready (${PEOPLE.length} accounts, ${DAYS} days each). Hourly job: ${JSON.stringify(tick)}`,
  );
  console.log(`Sign in at http://localhost:5173/login with  ${emailOf('demo')}  /  ${PASSWORD}`);
  console.log('Sample people use sample.<name>@example.com with the same password.\n');
  await disconnectDb();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
