/**
 * Words for the API docs: one entry per endpoint, keyed "METHOD /path" with OpenAPI-style {params}.
 * The request rules (body, query, path parameters) are NOT written here: they are read from the zod
 * schemas each route validates with. A test (test/openapi.test.ts) fails if a route has no entry here,
 * or an entry has no route, so the docs can't drift from the code.
 *
 * Fields: s = summary, r = what a success returns (shape names are the TypeScript types in
 * packages/shared), code = success status (default 200), e = extra error statuses besides 400/401,
 * d = longer description.
 */
export interface RouteDoc {
  s: string;
  r?: string;
  code?: 200 | 201 | 204;
  e?: number[];
  d?: string;
}

export const ROUTE_DOCS: Record<string, RouteDoc> = {
  // ---- System
  'GET /health': { s: 'Health check', r: '{ ok, db, version, uptimeSec }', e: [503] },

  // ---- Auth (sign-up, sign-in, sessions)
  'POST /auth/signup': {
    s: 'Create an account',
    r: 'AuthResponse { accessToken, user }. Sets the httpOnly refresh cookie.',
    code: 201,
    e: [409, 429],
    d: 'Sends a verification email. Rate limited per IP.',
  },
  'POST /auth/login': {
    s: 'Sign in',
    r: 'AuthResponse. Sets the refresh cookie.',
    e: [423, 429],
    d: '5 wrong passwords lock the account for 15 minutes (423). Unknown email and wrong password give the same 401.',
  },
  'POST /auth/refresh': {
    s: 'Get a new access token',
    r: 'AuthResponse',
    d: 'Uses and rotates the refresh cookie. Re-using an old cookie revokes the whole session family.',
  },
  'POST /auth/logout': {
    s: 'Sign out on this device',
    code: 204,
    d: 'Revokes the refresh cookie and clears it.',
  },
  'POST /auth/verify-email': {
    s: 'Confirm your email with the 6-digit emailed code',
    r: '{ user }',
    d: 'Body: { email, code }. A code allows 5 guesses and works for 48 hours; only the newest code works.',
    e: [429],
  },
  'POST /auth/resend-verification': {
    s: 'Email a new confirmation code (at most one a minute)',
    r: '{ message } (always the same answer)',
    e: [429],
  },
  'POST /auth/forgot-password': {
    s: 'Email a 6-digit password reset code (at most one a minute)',
    r: '{ message } (always the same answer, so it never reveals which emails exist)',
    e: [429],
  },
  'POST /auth/reset-password': {
    s: 'Set a new password with the emailed code',
    r: '{ message }',
    e: [429],
    d: 'Signs out every device.',
  },
  'POST /auth/change-password': {
    s: 'Change your password',
    code: 204,
    d: 'Needs the current password. Signs out your other devices.',
  },
  'GET /auth/me': { s: 'Your account', r: 'MeDto' },
  'GET /auth/username-available': { s: 'Is this username free?', r: '{ available }' },

  // ---- Your account
  'GET /me': { s: 'Your account', r: 'MeDto' },
  'PATCH /me': {
    s: 'Edit profile (name, username, bio, picture link, time zone, country, what you do)',
    r: 'MeDto',
    e: [409],
  },
  'PATCH /me/settings': {
    s: 'Edit day start, streak line, health targets and hidden pages',
    r: 'MeDto',
    d: 'A new day start re-scores all your days.',
  },
  'PATCH /me/privacy': { s: 'Edit who sees your profile and which numbers', r: 'MeDto' },
  'PUT /me/main-goal': { s: 'Set your main goal', r: 'MeDto' },
  'POST /me/main-goal/achieve': { s: 'Mark the main goal achieved', r: 'MeDto', e: [404] },
  'POST /me/main-goal/reopen': { s: 'Reopen the main goal', r: 'MeDto', e: [404] },
  'DELETE /me/main-goal': { s: 'Remove the main goal', r: 'MeDto' },
  'POST /me/onboarding': {
    s: 'Save first-run setup',
    r: 'MeDto',
    d: 'Every field is optional. `categories` creates the ones you do not have yet.',
  },

  // ---- Planning
  'GET /categories': { s: 'Your categories', r: '{ items: CategoryDto[] }' },
  'POST /categories': { s: 'Add a category', r: 'CategoryDto', code: 201, e: [409] },
  'PUT /categories/order': {
    s: 'Set the order of your categories (every id, once)',
    code: 204,
  },
  'GET /categories/{id}': {
    s: 'A category’s page: notes, list, time spent and latest blocks',
    r: 'CategoryPageDto',
    e: [404],
  },
  'PUT /categories/{id}/page': {
    s: 'Save the notes and list on a category’s page',
    r: 'CategoryPageDto',
    e: [404],
  },
  'PATCH /categories/{id}': { s: 'Edit a category', r: 'CategoryDto', e: [404, 409] },
  'DELETE /categories/{id}': { s: 'Delete a category (blocks keep no category)', code: 204, e: [404] },
  'GET /templates': { s: 'Your day formats', r: '{ items: TemplateDto[] }' },
  'GET /templates/{id}': { s: 'One day format', r: 'TemplateDto', e: [404] },
  'POST /templates': { s: 'Create a day format', r: 'TemplateDto', code: 201, e: [409] },
  'POST /templates/from-day/{date}': {
    s: 'Save a day as a day format',
    r: 'TemplateDto',
    code: 201,
    e: [409],
  },
  'PATCH /templates/{id}': { s: 'Edit a day format', r: 'TemplateDto', e: [404, 409] },
  'DELETE /templates/{id}': { s: 'Delete a day format', code: 204, e: [404] },
  'GET /days/{date}': { s: 'One day: blocks, notes and score', r: 'DayDto' },
  'PUT /days/{date}': { s: 'Replace a whole day', r: 'DayDto' },
  'PATCH /days/{date}': { s: 'Edit the day notes', r: 'DayDto' },
  'POST /days/{date}/blocks': { s: 'Add a block (optionally at a position)', r: 'DayDto', code: 201 },
  'POST /days/{date}/blocks/reorder': { s: 'Reorder blocks (all ids, new order)', r: 'DayDto' },
  'PATCH /days/{date}/blocks/{id}': { s: 'Edit a block (status, times, title…)', r: 'DayDto', e: [404] },
  'DELETE /days/{date}/blocks/{id}': { s: 'Delete a block', r: 'DayDto', e: [404] },
  'POST /days/{date}/blocks/{id}/start': { s: 'Start a block now (records the time)', r: 'DayDto', e: [404] },
  'POST /days/{date}/apply-template': {
    s: 'Apply a template (replace or add to end)',
    r: 'DayDto',
    e: [404],
  },
  'POST /days/{date}/copy-from/{src}': { s: 'Copy another day’s plan', r: 'DayDto' },

  // ---- Tracking
  'GET /tasks': { s: 'List tasks (filters, sort, cursor paging)', r: 'Paginated<TaskDto>' },
  'POST /tasks': { s: 'Add a task', r: 'TaskDto', code: 201 },
  'GET /tasks/{id}': { s: 'One task', r: 'TaskDto', e: [404] },
  'PATCH /tasks/{id}': { s: 'Edit a task', r: 'TaskDto', e: [404] },
  'POST /tasks/{id}/done': { s: 'Mark done', r: 'TaskDto', e: [404] },
  'POST /tasks/{id}/missed': { s: 'Mark missed (counts against today)', r: 'TaskDto', e: [404] },
  'POST /tasks/{id}/reopen': { s: 'Reopen', r: 'TaskDto', e: [404] },
  'DELETE /tasks/{id}': { s: 'Delete a task', code: 204, e: [404] },
  'GET /weeks/{monday}': { s: 'A week plan (empty if none yet)', r: 'WeekDto' },
  'PUT /weeks/{monday}': { s: 'Replace a week plan', r: 'WeekDto' },
  'GET /month-goals': { s: 'Goals for a month', r: '{ items: MonthGoalDto[] }' },
  'POST /month-goals': { s: 'Add a month goal', r: 'MonthGoalDto', code: 201 },
  'POST /month-goals/carry': {
    s: 'Carry unfinished goals to the next month',
    r: '{ items: MonthGoalDto[] }',
    code: 201,
  },
  'PATCH /month-goals/{id}': { s: 'Edit a month goal', r: 'MonthGoalDto', e: [404] },
  'DELETE /month-goals/{id}': { s: 'Delete a month goal', code: 204, e: [404] },
  'GET /stats/day/{date}': { s: 'Score of one day', r: 'DayStatDto' },
  'GET /stats/streak': { s: 'Current and best streak', r: 'StreakDto' },
  'GET /stats/range': { s: 'Every day’s score in a range (max 400 days)', r: 'RangeDto' },
  'GET /stats/heatmap': { s: 'A year of day scores', r: '{ year, days }' },
  'GET /stats/summary': { s: 'Today/week/month vs the previous period', r: 'SummaryDto' },

  // ---- Health (private: never shared)
  'GET /foods': { s: 'Your saved foods', r: '{ items: FoodDto[] }' },
  'POST /foods': { s: 'Save a food', r: 'FoodDto', code: 201, e: [409] },
  'PATCH /foods/{id}': { s: 'Edit a food', r: 'FoodDto', e: [404, 409] },
  'DELETE /foods/{id}': { s: 'Delete a food', code: 204, e: [404] },
  'GET /diet': { s: 'Daily protein, calories and water in a range', r: '{ items }' },
  'GET /diet/{date}': { s: 'One day of meals and water', r: 'DietDayDto' },
  'PUT /diet/{date}': { s: 'Replace one day of meals and water', r: 'DietDayDto' },
  'GET /routines': { s: 'Your workout routines', r: '{ items: RoutineDto[] }' },
  'POST /routines': { s: 'Add a routine', r: 'RoutineDto', code: 201, e: [409] },
  'PATCH /routines/{id}': { s: 'Edit a routine', r: 'RoutineDto', e: [404, 409] },
  'DELETE /routines/{id}': { s: 'Delete a routine', code: 204, e: [404] },
  'GET /workouts': { s: 'Workout days and minutes in a range', r: '{ items }' },
  'GET /workouts/{date}': { s: 'One day of workouts', r: 'WorkoutDayDto' },
  'PUT /workouts/{date}': { s: 'Replace one day of workouts', r: 'WorkoutDayDto' },
  'GET /body': { s: 'Waist and weight in a range', r: '{ items }' },
  'PUT /body/{date}': { s: 'Set waist/weight for a date', r: 'BodyDto' },
  'DELETE /body/{date}': { s: 'Remove a date’s measurements', code: 204 },
  'GET /metrics': { s: 'Your daily numbers', r: '{ items: MetricDto[] }' },
  'POST /metrics': { s: 'Add a daily number', r: 'MetricDto', code: 201 },
  'PATCH /metrics/{id}': { s: 'Edit a daily number', r: 'MetricDto', e: [404] },
  'DELETE /metrics/{id}': { s: 'Delete a daily number and its values', code: 204, e: [404] },
  'GET /metric-logs': { s: 'Logged values in a range', r: '{ items }' },
  'PUT /metric-logs/{date}': { s: 'Set or clear values for a date', r: 'MetricLogDto' },

  // ---- People
  'GET /users/search': {
    s: 'Find people by name or username',
    r: 'Paginated<PersonDto>',
    d: 'Each result says how you are connected (friends, request sent…). Leaves out you, private profiles, unconfirmed emails and anyone blocked either way.',
  },
  'GET /users/{username}': {
    s: 'A profile',
    r: 'ProfileDto',
    e: [404],
    d: 'Only the numbers the owner shares. Private profiles and blocks answer 404.',
  },
  'GET /users/{username}/report': {
    s: 'Someone’s week or month so far, day by day',
    r: 'ReportDto',
    e: [404],
    d: 'Follows the "daily history" switch (showHeatmap); 404 when it is not shared with you.',
  },
  'GET /users/{username}/day/{date}': {
    s: 'A friend’s shared plan for a day',
    r: 'SharedDayDto',
    e: [403, 404],
    d: 'Friends only, and only if they switched "share my day plan" on. Never includes notes.',
  },
  'GET /friends': { s: 'Your friends (with what they share)', r: '{ items: FriendDto[] }' },
  'GET /friends/requests': {
    s: 'Requests sent to you (in) or by you (out)',
    r: '{ items: FriendRequestDto[] }',
  },
  'GET /friends/blocked': { s: 'People you blocked', r: '{ items: UserCardDto[] }' },
  'POST /friends/requests': {
    s: 'Send a friend request by username',
    r: '{ id, status }',
    code: 201,
    e: [404, 409, 429],
    d: 'If they already asked you, this accepts their request instead.',
  },
  'POST /friends/requests/{id}/accept': { s: 'Accept a request', r: '{ id }', e: [404] },
  'POST /friends/requests/{id}/decline': { s: 'Decline a request', code: 204, e: [404] },
  'DELETE /friends/requests/{id}': { s: 'Cancel a request you sent', code: 204, e: [404] },
  'DELETE /friends/{userId}': { s: 'Remove a friend', code: 204, e: [404] },
  'POST /friends/{userId}/block': { s: 'Block someone', code: 204, e: [404] },
  'DELETE /friends/{userId}/block': { s: 'Unblock', code: 204, e: [404] },

  // ---- Groups
  'GET /groups': { s: 'Your groups', r: '{ items: GroupDto[] }' },
  'POST /groups': { s: 'Create a group', r: 'GroupDetailDto', code: 201, e: [409] },
  'GET /groups/invite/{code}': { s: 'Preview a group from its invite code', r: 'GroupInviteDto', e: [404] },
  'POST /groups/join/{code}': {
    s: 'Join with an invite code',
    r: 'GroupDetailDto',
    code: 201,
    e: [404, 409],
  },
  'GET /groups/{id}': { s: 'A group you are in', r: 'GroupDetailDto', e: [404] },
  'PATCH /groups/{id}': { s: 'Rename / edit description (owner)', r: 'GroupDetailDto', e: [403, 404] },
  'DELETE /groups/{id}': { s: 'Delete a group (owner)', code: 204, e: [403, 404] },
  'POST /groups/{id}/invite-code/rotate': {
    s: 'Make a new invite code (owner)',
    r: 'GroupDetailDto',
    e: [403, 404],
  },
  'POST /groups/{id}/leave': {
    s: 'Leave a group',
    code: 204,
    e: [404],
    d: 'If the owner leaves, the earliest member takes over.',
  },
  'DELETE /groups/{id}/members/{userId}': {
    s: 'Remove a member (owner)',
    r: 'GroupDetailDto',
    e: [403, 404],
  },
  'POST /groups/{id}/members/{userId}/make-owner': {
    s: 'Hand over ownership (owner)',
    r: 'GroupDetailDto',
    e: [403, 404],
  },

  // ---- Community
  'GET /leaderboards': {
    s: 'A leaderboard (friends, a group, your country, or global)',
    r: 'LeaderboardDto',
    e: [404],
    d: 'Ranked by Consistency Score; cached 60 s. Only confirmed emails; global and country show public profiles only, and country is always the one you chose.',
  },
  'GET /feed': { s: 'Activity from friends or one group', r: 'Paginated<FeedEventDto>', e: [404] },
  'POST /events/{id}/react': { s: 'React 👏 🔥 or 💪 (replaces yours)', code: 204, e: [404] },
  'DELETE /events/{id}/react': { s: 'Remove your reaction', code: 204 },
  'GET /notifications': { s: 'Your notifications, newest first', r: 'Paginated<NotificationDto>' },
  'GET /notifications/unread-count': { s: 'How many are unread', r: '{ count }' },
  'POST /notifications/read': { s: 'Mark some or all as read', code: 204 },
  'POST /internal/cron/tick': {
    s: 'Run the hourly job (for an outside scheduler)',
    r: '{ users, finalised, risk, passed, errors }',
    e: [404, 409],
    d: 'Needs the header x-cron-secret. Answers 404 when CRON_SECRET is not set.',
  },

  // ---- Your data
  'GET /export': { s: 'Download all your data as JSON', r: 'a JSON file' },
  'POST /import/legacy': {
    s: 'Import an old Personal Tracker backup',
    r: 'ImportResult',
    e: [413],
    d: 'Body up to 8 MB. dryRun previews; merge adds only what is missing; replace deletes first.',
  },
  'DELETE /account': {
    s: 'Delete your account and everything in it',
    code: 204,
    d: 'Needs "DELETE <username>" and your password. Cannot be undone.',
  },
};
