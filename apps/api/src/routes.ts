/**
 * Every API router and the path it is mounted at under /api/v1. app.ts mounts them from this list, and the
 * API docs (openapi/document.ts) read the same list, so a new router can't be served without being documented.
 */
import type { Router } from 'express';
import { authRouter } from './modules/auth/router.js';
import { healthRouter } from './modules/health/router.js';
import { categoriesRouter } from './modules/categories/router.js';
import { templatesRouter } from './modules/templates/router.js';
import { daysRouter } from './modules/days/router.js';
import { statsRouter } from './modules/stats/router.js';
import { tasksRouter } from './modules/tasks/router.js';
import { weeksRouter } from './modules/weeks/router.js';
import { monthGoalsRouter } from './modules/monthGoals/router.js';
import { meRouter } from './modules/me/router.js';
import { dietRouter, foodsRouter } from './modules/nutrition/router.js';
import { bodyRouter, routinesRouter, workoutsRouter } from './modules/workouts/router.js';
import { metricLogsRouter, metricsRouter } from './modules/metrics/router.js';
import { usersRouter } from './modules/social/usersRouter.js';
import { friendsRouter } from './modules/social/friendsRouter.js';
import { groupsRouter } from './modules/social/groupsRouter.js';
import { leaderboardsRouter } from './modules/leaderboards/router.js';
import { eventsRouter, feedRouter } from './modules/activity/feedRouter.js';
import { notificationsRouter } from './modules/activity/notificationsRouter.js';
import { internalRouter } from './modules/internal/router.js';
import { dataRouter } from './modules/data/router.js';

export const MOUNTS: ReadonlyArray<readonly [string, () => Router]> = [
  ['/health', healthRouter],
  ['/auth', authRouter],
  ['/categories', categoriesRouter],
  ['/templates', templatesRouter],
  ['/days', daysRouter],
  ['/stats', statsRouter],
  ['/tasks', tasksRouter],
  ['/weeks', weeksRouter],
  ['/month-goals', monthGoalsRouter],
  ['/me', meRouter],
  ['/foods', foodsRouter],
  ['/diet', dietRouter],
  ['/routines', routinesRouter],
  ['/workouts', workoutsRouter],
  ['/body', bodyRouter],
  ['/metrics', metricsRouter],
  ['/metric-logs', metricLogsRouter],
  ['/users', usersRouter],
  ['/friends', friendsRouter],
  ['/groups', groupsRouter],
  ['/leaderboards', leaderboardsRouter],
  ['/feed', feedRouter],
  ['/events', eventsRouter],
  ['/notifications', notificationsRouter],
  ['/internal', internalRouter],
  ['/', dataRouter], // /export, /import/legacy, /account
];
