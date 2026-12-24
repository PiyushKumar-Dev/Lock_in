# Build log

A diary of the build. Each step lists what was built, why, the decisions made along the way, anything
that differs from the plan, and the problems hit and how they were fixed. Newest step at the bottom.

## Before any code: the plan (14–15 Dec 2026)

- You asked for the folder structure, all Mongoose schemas with indexes, the full endpoint list and the
  deployment plan before any code. That became [PLAN.md](PLAN.md), approved on 15 Dec.
- **Rules you set:**
  - Never copy your own plans or data from the old tracker into the app. New users start empty. Only the
    _logic_ (scoring, timing) is kept. Starter templates are generic examples.
  - Code lives in `D:\Desktop\Personal_Tracker` on your PC. You push to GitHub yourself.
  - Work through a whole build step without stopping, post check-ins along the way, and stop at the end of
    each step until you say "continue".
- **Changes from the original spec (PLAN.md section 0), all approved:**
  - **Node 22 LTS** instead of Node 20, because Node 20 reached end of life.
  - **Hourly GitHub Actions "cron tick"** calling the API, because Render's free plan sleeps and an
    in-process timer would not fire while asleep.
  - **Own sanitize middleware** instead of `express-mongo-sanitize`, which breaks on Express 5.
  - **Brevo SMTP** for email (free tier, works with Nodemailer).
  - An **AuthToken** collection for verify/reset links and a **User.stats** sub-document for cached streaks.

### How the code gets to your PC

The code is written and tested in a cloud workspace, then copied to your folder: the project is packed
into `lockin.tar.gz` (without `node_modules`, build output and `.env`), placed in
`D:\Desktop\Personal_Tracker\.sync\` and unpacked over the folder. Your folder is the source of truth.
`.env` files are never copied, so your secrets stay only on your PC.

---

## Step 1: Foundations and accounts (15 Dec 2026)

### Checkpoint 1: monorepo and tooling

- **Built:** npm workspaces (`apps/api`, `apps/web`, `packages/shared`), shared TypeScript config,
  ESLint 9 + Prettier, Husky pre-commit hook, `.editorconfig`, `.gitignore` (ignores `.env`, `.data/`,
  `.sync/`), `.nvmrc` (22), `docker-compose.yml` (optional local MongoDB), GitHub Actions CI with a
  gitleaks secret scan.
- **Why:** one repo keeps the website, API and rules in step; CI catches mistakes before deploy.
- **Problem:** `npm install` crashed with "Cannot read properties of null (reading 'edgesOut')", an npm
  bug in resolving peer dependencies. **Fix:** `.npmrc` with `legacy-peer-deps=true`, plus adding
  `@testing-library/dom` explicitly because peers are no longer installed automatically.

### Checkpoint 2: API and authentication

- **Built:** Express 5 app (`app.ts`) with helmet, CORS, rate limits, pino logs, body limit, sanitize,
  zod validation and one error format; env checking (`config/env.ts`); Mongo connection; User,
  RefreshToken and AuthToken models; sign-up, login, logout, refresh with rotation and family revocation,
  email verification, forgot/reset password, `GET /auth/me`, username availability; emails through
  Nodemailer (printed to the console when no SMTP is set); Swagger docs at `/api/docs`.
- **Decisions:**
  - Access token in memory, refresh token in an httpOnly cookie, rotated and stored hashed (spec).
  - Login burns the same bcrypt time for unknown emails so accounts can't be discovered by timing.
  - `COOKIE_SECURE` must be true in production, enforced at start-up.
- **Problems and fixes:**
  - `mongoose.set('sanitizeFilter')` would have broken legitimate `$gt` queries the app builds itself.
    Removed; user input is cleaned by the sanitize middleware and strict zod schemas instead.
  - Turning off `autoIndex` in production would mean indexes are never created on a fresh Atlas
    database. Left on.
- **Tests:** 28 API tests (auth flows, lockout, token reuse, validation, headers).

### Checkpoint 3: website shell and auth pages

- **Built:** React + Vite + Tailwind 4 + TanStack Query; API client with automatic refresh on 401
  (single-flight, shared across tabs with `navigator.locks`); AuthProvider and route guards; landing,
  login, signup (live username check), forgot/reset password and verify pages; app shell with side menu and
  phone bottom bar; toasts; theme colours and dark mode.
- **Problems and fixes (React lint rules):** `Date.now()` during render moved into a state initializer;
  `watch()` replaced by `useWatch`; a setState inside an effect replaced by a debounced query for the
  username check.
- **Tests:** shared 6, API 28, web 5. Lint and type checks clean. Synced to your PC.
- **Running on your PC:** Node 24, `apps\api\.env` with `MONGODB_URI=memory` and a random JWT secret,
  `npm run dev`, open http://localhost:5173.

---

## Step 2: Scoring engine, Today page, templates and categories (16 Dec 2026)

### Checkpoint 1: scoring port

- **Built:** `packages/shared/src/scoring.ts` (schedule, blockCredit, taskScoreDate, scorePct, dayTotals,
  periodScore, freeGaps, computeStreak) and `time.ts` date helpers. See [scoring.md](scoring.md).
- **How it was verified:** the old tracker's logic copied verbatim into `test/legacy-reference.js`; both
  run on 5,000 random days and must match exactly. Coverage threshold set to 100%.

### Checkpoint 2: API for days, blocks, categories, templates and scores

- **Built:** Category, Template, Day (blocks embedded with a `position`) and DailyScore models;
  `/categories`, `/templates` (plus 4 generic starter templates and "save day as template"), `/days/:date`
  (get, replace, notes, add/patch/delete/reorder blocks, Start, apply template, copy from another day),
  `/stats/day/:date` and `/stats/streak`.
- **Decisions:**
  - The server recalculates and stores the score after **every** change (`recomputeDay`). The browser's
    number is never trusted.
  - Block ids are created in the browser so an optimistic row and the saved row share one id.
  - Applying a starter template creates its generic categories if you don't have them yet.
  - Tasks plug into scoring later through `setTaskLoader()`, so step 2 didn't need tasks to exist.
- **Problem:** WeekPlan was first designed as a nested array (`days[7][]`), which Mongoose types handle
  badly. Reworked to flat `items[{ day 0–6, title, done }]` (used in step 3).

### Checkpoint 3: Today page and Settings

- **Built:** Today page with the 7 readout cards (progress, streak, blocks done, time saved, time lost,
  free gaps, now/planned), SVG timeline with a "now" marker, drag-and-drop block table with inline
  editing, status, Start button, fixed start, notes; template picker, copy another day, save as template;
  empty-day screen with starters. Settings → Categories and Templates.
- **Decisions:** autosave drafts (`useDraft`) instead of Save buttons; server answers applied only when no
  newer edit is in flight (`useDay`).
- **Problems and fixes:** the test's fake server reverted edits (made it stateful); new starter categories
  didn't appear until refresh (now refetched after day changes); a readout sub-line was cut off (truncate
  removed); a dark-mode screenshot looked wrong only because it was taken mid-transition.
- **Tests:** shared 48, API 39, web 9. Synced to your PC. New dependency: `@dnd-kit` → run `npm install`.

---

## Step 3: Tasks, Week, Month, Progress and stats (16 Dec 2026)

### Checkpoint 1: shared schemas

- **Built:** `packages/shared/src/schemas/tracking.ts`: task input/patch/query and `TaskDto`; week plan
  (`weekPut`, `WeekDto`); month goals (statuses not started / in progress / done / dropped, `YYYY-MM`
  months, carry-over); stats DTOs (`DayStatDto`, `RangeDto`, `SummaryDto`); `addMonths()` helper.

### Checkpoint 2: API (tasks, weeks, month goals, stats)

- **Built:**
  - `/tasks`: list with scope (day/week/month/personal), status (open/done/all), sort (priority or due),
    paging cursor; create, edit, done, missed, reopen, delete. `?for=<date>` returns the Today panel:
    tasks scoring that day, plus overdue and undated open tasks when the date is today.
  - Task scoring hooked in with `setTaskLoader(tasksScoringOn)`. Changing a task re-scores **both** the old
    and the new score date (for example when you move a due date).
  - `/weeks/:monday` (get, replace) and `/month-goals` (list by month, create, edit, delete,
    `/carry` copies unfinished goals from one month into the next).
  - `/stats/range?from&to` (per-day stats plus period score), `/stats/heatmap?year`, `/stats/summary`
    (today vs yesterday, this week vs last, this month vs last, streaks).
- **Decisions:**
  - `doneAt` and `missedOn` are stamped by the server **in your time zone**, never sent by the browser.
  - Personal tasks can carry a budget (an amount you plan to spend). Grocery is removed entirely, as asked.
- **Tests:** 48 API tests pass (9 new: task scoring on due/missed date, list/sort/paging, Today panel,
  weeks, carry-over, stats, and that one user can't see another's data).

### Checkpoint 3: website pages

- **Built:**
  - **Tasks page:** add bar (title, priority, scope, due date, budget for personal), filters by scope and
    status, sort, overdue chips, done/missed/reopen/delete, inline editing, "load more" paging,
    open-budget total.
  - **Today → Tasks panel:** the day's tasks with quick add (due that day). The live score on Today now
    includes the tasks that score that day.
  - **Week page:** week navigation, readouts (week score, planned items done, goals done, checklist items
    done), week goals checklist, and one card per day with its score, tasks due and its own checklist.
  - **Month page:** month navigation, readouts, goals table (category, target, deadline, status, progress
    bar; setting Done also sets 100%), "carry over unfinished from last month", and a calendar coloured by
    each day's score that links to the day.
  - **Progress page:** three score rings (today, this week, this month) with change vs the previous period,
    current and best streak, streak days in the last 30, best day, a 30-day bar chart with the streak line
    and a table view, and a year heatmap you can page back through.
- **Decisions:**
  - Charts follow a data-visualisation checklist: one colour for one series (so no legend), a dashed
    labelled streak line, hover tooltips, a "Show as table" view, and a one-colour green scale for the
    calendar and heatmap with a legend.
  - Future days show no score (an open task due later would otherwise show as 0%).
  - Tasks, Week, Month and Progress load on first visit (code splitting): the main download dropped from
    931 kB to 471 kB because the chart library only loads with Progress.
  - Week plans are saved as a whole document on each change, with the same "newest edit wins" guard as Today.
- **Problems and fixes:**
  - The React lint rule couldn't keep a memo keyed on the date on Today. The task filter is now a plain
    calculation (cheap).
  - Week day cards were too narrow at 7 columns on a laptop, cutting checklist text. Now 4 columns until
    very wide screens.
  - Month calendar cells were very tall; now a fixed height.
  - The heatmap opened at January on phones; it now starts scrolled to the latest weeks.
- **New dependency:** `recharts` → run `npm install` on your PC after syncing.
- **Tests:** web 15 (6 new for Tasks, Today panel, Week, Month, Progress). Checked in a real browser in
  light, dark and phone sizes.

## Step 4: Health, Settings, export, import and delete account (16 Dec 2026)

### Checkpoint 1: shared schemas

- **Built:** `schemas/health.ts` (foods, meals, water, routines, workouts, body measurements, daily numbers)
  and `schemas/account.ts` (profile, settings, privacy, main goal, onboarding, change password, delete
  account, old-tracker import). `daysBetween()` was added to `time.ts` for the main-goal countdown.
- **Tests:** shared 58.

### Checkpoint 2: API

- **Built:** 7 new collections (foods, diet days, routines, workout days, body measurements, metrics,
  metric logs) and the `registry.ts` list of every per-user collection. Routes for `/me` (profile,
  settings, privacy, main goal, onboarding), `/foods`, `/diet`, `/routines`, `/workouts`, `/body`,
  `/metrics`, `/metric-logs`, `/export`, `/import/legacy`, `DELETE /account` and
  `POST /auth/change-password`.
- **Decisions:**
  - **Water is stored in litres** (like your old tracker), not millilitres.
  - **Body measurements are saved per date with PUT**, which replaces that date's row (simpler than
    partial edits; the page always sends both waist and weight).
  - **Change password lives under `/auth`**, not `/me`, because the refresh cookie is only sent to
    `/api/v1/auth/*` and changing the password must keep this device signed in while signing out the others.
  - **Changing your day start re-scores every past day** (`rescoreAll()`), because the day start changes
    how late blocks count. Changing the streak line only recalculates the streak.
  - **Import body limit is 8 MB** for `/import/legacy` only; every other route keeps the 200 kB limit.
  - **Import "merge"** keeps your current settings and main goal (it only fills the goal if you have none);
    **"replace"** takes them from the backup. The grocery list is skipped (Lock-in has no grocery feature).
  - **Delete account** needs the phrase `DELETE <username>` plus your password, and removes every
    collection listed in the registry, all sessions and the account itself.
- **Problems and fixes:**
  - The data router was mounted at `/` with `requireAuth` for the whole router, which would have turned
    every unknown URL into 401 instead of 404. Now `requireAuth` is added per route (with a test).
  - Health and Settings data are private: no friend, group or feed route reads them (social arrives in step 5).
- **Known gap:** the OpenAPI document at `/api/docs` still only describes the auth routes. Steps 2–4
  routes are listed in the README and walkthroughs; the OpenAPI file gets them in step 8.
- **Tests:** API 67 (19 new: account, health, import).

### Checkpoint 3: website

- **Built:**
  - **Health → Nutrition:** protein / calories / water against your targets, quick-add chips from your food
    list per meal, the day's entries, add a row, copy yesterday's meals, water with "Add 250 ml", a 7-day
    protein chart with your target line, and your food list.
  - **Health → Workouts:** readouts (done today, workout days and minutes this week, latest waist/weight),
    add a routine to today, the exercises table, body measurements (chart and table), routines editor.
  - **Daily numbers** on Today (fill in, tick when on target) and on Week (a grid with totals/averages).
    Week also shows "Workout days" and "Protein on target".
  - **Settings** now has 8 tabs: Profile, Day & goal, Categories, Day templates, Daily numbers, Privacy,
    Your data (export, old-tracker import with preview) and Account (email, change password, delete).
  - **Main goal bar** in the top bar: goal, days left, "Achieved it".
  - **First-run setup** at `/welcome`: day start and streak line, main goal, privacy, first plan.
- **Decisions:**
  - Onboarding saves nothing until the last step, then one request; the starter is only applied if today is empty.
  - Settings panels and onboarding are lazy-loaded so the main download stays under 500 kB (490 kB).
  - Reading the chosen backup uses `FileReader`, which works in every browser (and in tests).
- **Problems and fixes:**
  - "Water (L)" wrapped onto two lines; fixed.
  - After deleting the account the app briefly lands on the sign-in page rather than the landing page;
    that's fine (you're signed out either way).
- **Noted for step 7 (mobile):** the phone bottom bar has 5 slots (Today, Progress, Tasks, Leaderboard,
  Settings), so Health is reached from Today's Protein/Exercise links or the menu on larger screens. Step 7
  adds a "More" menu.
- **New dependencies:** none. No `npm install` needed after syncing.
- **Tests:** web 27 (12 new). Checked in a real browser in light, dark and phone sizes.

## Step 5: Friends, profiles, groups and privacy (17 Dec 2026)

From step 5 on, Piyush asked for steps 5–7 to run back to back (check-ins still sent), and for deployment to
be its own phase after the website is finished.

### Checkpoint 1: shared schemas

- **Built:** `schemas/social.ts`: limits (500 friends, 50 waiting requests, groups of 50, 20 groups per
  person), invite codes (6 characters from an alphabet without look-alikes such as 0/O and 1/I/L),
  inputs (username, search, friend request, group, invite code) and response shapes (`UserCardDto`,
  `ProfileDto`, `FriendDto`, `FriendRequestDto`, `SharedDayDto`, `GroupDto`, `GroupDetailDto`,
  `GroupInviteDto`). `makeInviteCode()` makes a code.
- **Tests:** shared 61.

### Checkpoint 2: API

- **Built:** `Friendship` and `Group` collections; `modules/social/` with `access.ts` (all privacy rules
  in one place), `usersRouter.ts` (search, profile, shared day plan), `friendsRouter.ts` (requests,
  friends, block), `groupsRouter.ts` (groups, invites, members) and `cleanup.ts` (export and account
  deletion).
- **Decisions (the privacy rules):**
  - **Blocking** either way hides two people from each other completely; the blocked person gets
    "not found", never "you are blocked".
  - **Public** profile: any signed-in person sees the numbers you chose to share.
  - **Friends only** (the default): strangers see only your name and picture, so they can still add you.
  - **Private**: nobody else can open your profile, find you in search or send you a request. You can
    still send requests, and accepted friends still see your shared numbers.
  - Each number (today's score, streak, week score, heatmap, main goal, day plan) has its own switch in
    Settings → Privacy, and the server leaves out what's switched off. Health data, notes and tasks are
    never shared.
  - **Search** leaves out unconfirmed emails (keeps throwaway accounts out). Adding someone by their exact
    username still works.
  - A **friend's day plan** shows titles, times, categories and status, never notes, and only when they
    switch "share my day plan" on.
  - **One row per pair of people** (`pair` = both ids sorted, unique), so two people can't end up with two
    friendships even if both press "Add" at the same moment. Adding someone who already asked you
    accepts their request. A declined request can be sent again.
  - **Groups** can't be found by id: non-members get 404. Joining is atomic (checks room and membership in
    the same database step). When the owner leaves, the member who joined first takes over; when the last
    person leaves, the group is deleted. Owners can rename, make a new invite code (the old one stops
    working), remove members, hand over ownership, and delete the group.
  - **Deleting your account** now also removes your friendships and requests and hands your groups on.
    "Download your data" now includes your friendships and groups.
- **Problems and fixes:** handing a group to the next member after the owner left didn't save the new
  owner's role (Mongoose can't combine "remove from list" and "change an item" in one save). It now
  writes the new member list in one update.
- **Tests:** API 83 (16 new in `social.test.ts`).

### Checkpoint 3: website

- **Built:**
  - **Friends** page with tabs: Friends (today's score and streak where shared), Requests (accept,
    decline, cancel; a red count on the tab), Find people (search as you type; "send a request anyway"
    for an exact username), Blocked (unblock).
  - **Profile** page `/u/<username>`: picture, name, bio, friend count, groups in common, the right
    button (Add friend, Cancel request, Accept/Decline, Remove friend, Block/Unblock, or Edit profile for
    yourself), shared numbers, main goal with countdown, "see their plan for today" and the year heatmap.
    `/u/<username>/day/<date>` shows a friend's shared plan.
  - **Groups** page (your groups, create, join with a code), **group** page (invite code and copy link,
    members, owner controls, leave, delete) and **invite link** page `/join/<code>` (preview, then join).
  - "Your profile" in the account menu, "See your profile" in Settings → Profile, Groups in the side menu.
- **Decisions:**
  - If someone opens an invite link before finishing first-run setup, setup sends them on to the invite
    afterwards.
  - The year heatmap on someone else's profile doesn't link anywhere (their days aren't yours to open).
  - Shared test helpers moved to `src/test/util.tsx` (fake signed-in user, fake API, renderer).
- **Problems and fixes:** the group name editor showed in small text (fixed); member rows on phones
  squeezed names to "Asha V…" (buttons now wrap under the name); "1 days" → "1 day".
- **New dependencies:** none.
- **Tests:** web 37 (10 new in `social.test.tsx`). Checked in a real browser in light, dark and phone sizes.

## Step 6: Leaderboards, activity feed, reactions, notifications and the hourly job (17 Dec 2026)

### Checkpoint 1: shared rules and schemas

- **Built:** `leaderboard.ts` (the Consistency Score, period windows, ranking order, streak milestones) and
  `schemas/feed.ts` (leaderboard, feed, reaction and notification inputs and response shapes).
- **Decisions:**
  - **CS = 0.7 × average + 0.3 × (counted days ÷ days so far × 100)**, rounded to one decimal. The average
    uses only counted days (≥ 240 planned minutes or ≥ 5 items), so tiny "100%" days don't count.
  - "Days so far" is clamped to the day you joined, so someone who signs up on Thursday isn't punished for
    Monday to Wednesday.
  - Fewer than 3 counted days → "Not ranked yet" (they're listed below the ranked people, never ranked).
  - Ties: longer streak, then earlier signup (as in the spec).
- **Tests:** shared 72, still 100% coverage on the rules.

### Checkpoint 2: API

- **Built:** `ActivityEvent`, `Reaction` and `Notification` collections; `modules/activity` (events,
  feed, reactions, notifications), `modules/leaderboards` (board maths, who is on which board, 60-second
  cache), `jobs/tick.ts` (the hourly job) and `modules/internal` (a protected URL that runs the job).
- **Decisions:**
  - **The job runs every hour, not once a night.** Everybody lives in a different time zone, so "after
    midnight", "8 PM" and "9 PM" happen at different moments for different people. Each hour the job asks,
    for each person, "what time is it for you?" and does what's due.
  - **Two ways to run it:** `node-cron` inside the API (on by default, `CRON_ENABLED`), and
    `POST /internal/cron/tick` with a secret header (`CRON_SECRET`) for an outside scheduler. The approved
    plan used a GitHub Actions timer because a free host can sleep; that choice is made in the deployment
    phase, and both options are ready. The endpoint is switched off (404) when no secret is set.
  - **Feed events come from finalised days.** A day becomes final the morning after (catching up at most 7
    days if the job didn't run). That way a "100% day" can't appear and then vanish when you untick
    something. Main-goal events are created the moment you press "Achieved it".
  - **Every event and notification has a unique `dedupeKey`**, so running the job twice in an hour (or a
    retry) never creates duplicates.
  - **Privacy:** the feed follows your Privacy switches (100% days need "day score", streaks need "streak",
    best weeks need "week score", goals need "main goal"); group joins are always visible to the group.
    Leaderboards blank the streak and 7-day line for people who hide them (they still rank fairly). Only
    confirmed emails appear on boards; private profiles never appear on the global board.
  - **"X passed you"** is checked once a day at 9 PM: the job remembers who was below you on your friends
    board yesterday (`User.stats.boardBelow`) and tells you who is above you now. It skips Mondays, because
    the week has just reset.
  - **"Streak at risk"** at 8 PM if you have a streak and today is still below your streak line.
  - Reactions: one per person per event; picking another emoji replaces yours. The author is notified once.
  - Notifications are deleted after 90 days (TTL index).
- **New dependency:** `node-cron` (API). **Run `npm install` once after this sync.**
- **New settings:** `CRON_ENABLED` (default `true`) and `CRON_SECRET` (default empty) in `apps/api/.env`.
  Both are optional for running locally.
- **Problems and fixes:** in tests, pretending users signed up weeks ago didn't work because Mongoose
  refuses to change `createdAt`; the test helper now writes it directly with the MongoDB driver.
- **Tests:** API 99 (16 new in `community.test.ts`).

### Checkpoint 3: website

- **Built:**
  - **Leaderboard** page: Friends / Global / each of your groups; This week / This month / All time. Rows
    show rank (medals for the top 3), picture, name, score, streak, ▲/▼ change and a 7-day line. Your row is
    highlighted and pinned to the bottom of the screen when you scroll past it or are on a later page. A
    note explains the score. If you aren't on a board it says why (email not confirmed, or private profile).
    If it's just you, it offers your profile link to copy.
  - **Activity** tab on the Friends page, and on every group page, with 👏🔥💪 reactions.
  - Each **group page** now shows this week's group leaderboard and the group's activity.
  - **Notification bell** in the top bar: red unread count (checked every minute), a list that opens the
    right page, and "Mark all read". On phones it opens full width.
- **Decisions:**
  - The phone layout of the leaderboard keeps rank, name and score, with the streak under the name; change
    and the 7-day line are on wider screens.
  - Reactions update instantly and roll back with a message if the server fails.
  - The "coming soon" placeholder page is gone (nothing uses it any more).
- **New dependencies:** none.
- **Tests:** web 42 (5 new in `community.test.tsx`). Checked in a real browser in light, dark and phone
  sizes with six sample accounts (screenshots `s6-*` in the project files).

## Step 7: Landing page, installable app, celebrations, demo data and end-to-end tests (17 Dec 2026)

### Checkpoint 1: front page and phone layout

- **Built:** a full landing page (hero with a small picture of a planned day, Plan / Track / Compete
  sections, a closing call to action); search and social-preview tags in `index.html` (title, description,
  canonical link, Open Graph and Twitter card, a 1200×630 preview picture); `robots.txt`.
- **Phone menu:** the bottom bar is now Today, Progress, Tasks, Leaderboard and **More**. More opens a
  sheet with Week, Month, Health, Friends, Groups and Settings (Health and the others had no way in on
  phones before).
- **Dark mode:** checked every new screen; the dim layer behind sheets and dialogs is now plain black at
  low opacity (the ink colour is light in dark mode, which looked grey).
- **Decisions:** the pictures on the landing page are plain HTML with made-up example rows, not real
  screenshots and nobody's data. The site address for the tags comes from `VITE_SITE_URL`, filled in at
  build time, so it's set once when we deploy.

### Checkpoint 2: installable app and offline Today

- **Built:** `manifest.webmanifest` and icons (installable on desktop and phones), a hand-written
  service worker (`public/sw.js`) with a build step that writes the list of files to keep, a saved copy
  of your days, streak, categories and tasks (TanStack Query persister, 7 days), offline sign-in from a
  saved profile, and an "You're offline" banner.
- **Decisions:**
  - Hand-written service worker instead of a plugin, so every line can be read and understood (about 50
    lines). It never caches API answers.
  - Edits made offline are queued while the tab is open and sent when you're back online. They don't
    survive closing the tab; that would need every change written as data, which is a bigger change
    worth doing only if people ask for it.
  - Sign-out wipes the saved copy and the saved profile.
- **New dependencies:** `@tanstack/react-query-persist-client`, `@tanstack/query-async-storage-persister`
  (web).

### Checkpoint 3: celebrations, Undo, invite friends

- **Built:** confetti the moment Today's score reaches 100% (not when you open a day that's already 100%);
  a "Main goal achieved!" dialog with confetti from both places you can mark it; an **Undo** on deleting a
  task (blocks already had one); a new setup step "Invite friends" with your profile link.
- **Decisions:** confetti is a small canvas script, no library; it is skipped completely for people whose
  system asks for reduced motion. Task delete waits 6 seconds before telling the server, so Undo needs no
  "restore" endpoint; closing the page in those seconds keeps the task (the safe direction).

### Checkpoint 4: demo data and end-to-end tests

- **Built:** `npm run seed` (one demo account and ten made-up people with generic names, 30 days of plans
  from the generic starter templates, friendships, a group, and feed events). It only ever touches its own
  eleven `@example.com` accounts. None of your own tracker data is used anywhere.
- **End-to-end tests** with Playwright (`npm run e2e`): sign up → plan → 100% (desktop and phone), friend
  request → accept, create group → join by invite link. All 4 runs pass.
- **New dependency:** `@playwright/test` (root, dev only). Run `npx playwright install chromium` once.
- **Problems and fixes:** the first e2e runs clicked the wrong buttons ("Add block" is "Add first block" on
  an empty day; the Groups page has its own "Invite code" box), fixed by waiting for the right page.
- **Tests:** shared 72, API 99, web 46 (4 new), e2e 4. Lint, types and formatting clean. Checked in a real
  browser using the production build: landing (light, dark, phone), offline reload of Today, confetti,
  the goal dialog and the phone More menu (screenshots `s7-*`).

### What's left before going live (the deployment phase)

- Choose hosting, database (Atlas), email (Brevo) and domain together; write `DEPLOY.md`.
- Set `VITE_SITE_URL`, `CRON_SECRET` (or keep the in-process timer), `COOKIE_SECURE=true`, CORS origin.
- Fill in the OpenAPI document for every endpoint (today it covers sign-in only).
- Add the e2e tests to CI.

## API docs and code & security review (17 Dec 2026)

**What you asked:** "prepare api docs and code and security review", and don't push to GitHub.

### 1. API docs for every endpoint

Before, the OpenAPI page only described the sign-in routes. Now all **120 endpoints** are documented,
and the documentation is **generated from the running code**, so it can't fall out of date:

- New `src/routes.ts` (`MOUNTS`): the single list of routers. `app.ts` mounts from it, the docs read it.
- `validate()` now remembers each route's zod schemas (`routeSchemas`), so the documented input is exactly
  what the server checks.
- New `src/openapi/descriptions.ts`: a summary, return value, success code and extra errors per endpoint.
- `src/openapi/document.ts` rewritten to put it together (parameters, bodies, responses, sign-in lock).
- New `test/openapi.test.ts` fails if a route has no description, if a description is stale, or if the
  list of public (no sign-in) routes changes.
- Written up in [api.md](api.md) (how to use `/api/docs`, the Authorize button, how it's generated,
  checklist for new endpoints, error codes).

### 2. Code and security review

Full write-up: [security-review.md](security-review.md). Summary of the fixes:

| #   | Fix                                                                                          |
| --- | -------------------------------------------------------------------------------------------- |
| F1  | Login failure counter is atomic (`$inc`), so parallel guesses can't dodge the lock           |
| F2  | Change password, delete account and import are on the strict rate limit                      |
| F3  | Forgot-password / resend emails are sent after answering (no timing leak); 1 link per minute |
| F4  | Friends feed no longer reveals groups you're not in; you can't react to those events         |
| F5  | Shared day plan hides the score when the owner hides day scores                              |
| F6  | Removing a group member replaces the invite code                                             |
| F7  | Leaving a group can't be undone by someone else leaving at the same moment                   |
| F8  | General per-IP rate limit on all of `/api/v1` (`API_RATE_LIMIT_*`)                           |
| F9  | `CRON_SECRET` must be empty or 32+ characters                                                |
| F10 | `/api/docs` off in production unless `API_DOCS=true`                                         |
| F11 | Access tokens stop working at once after password change/reset or account deletion           |
| F12 | Website CSP and `sw.js` caching headers: planned for the deployment phase (hosting config)   |

**Decisions**

- **F11 design:** checking the database on every request is the simplest way to revoke tokens but costs a
  read each time. We remember each user's "valid after" time for 30 seconds instead. The server that
  handles the change forgets it at once; other servers (when there are several) catch up within 30 s.
  `tokensValidAfter` is stored in whole seconds because a JWT's `iat` is in whole seconds; otherwise the
  token issued right after a change would be refused too.
- **F3 design:** `afterResponse()` runs the email work in the background. In tests it is awaited, so the
  tests can read the email straight after the response.
- **F12 deferred:** you asked to do hosting config together in the deployment phase, so the exact header
  values are written into the review instead of changing `vercel.json` now.

**Dependencies:** `mongoose` 8.19 → 9.13.6, `nodemailer` 7 → 10.6.7, `mongodb-memory-server` 10 → 12.
Mongoose 9 renamed the `new: true` option to `returnDocument: 'after'` (changed everywhere) and type-checks
query filters more strictly (one cast in `feedRouter.ts`). `npm audit`: 1 low item left (esbuild, dev only).

**Problems along the way**

- The OpenAPI test first expected `GET /templates/starters` to be public; it isn't (the whole templates
  router needs sign-in), so the test was right to fail and the expectation was fixed.
- Mongoose 9's stricter filter types rejected the feed's combined `$and` filter; it's cast through `unknown`
  since the filter is built from typed pieces.
- The "resend invalidates the old link" test now waits out the new 1-minute cooldown by back-dating the
  first link.
- The old test cron secret was too short for the new 32-character rule; tests use a longer one.

**Tests:** 72 shared, 110 API (was 99), 46 web. Lint, typecheck and formatting clean.

**On your PC:** run `npm install` (new package versions). The first `npm run dev` with `MONGODB_URI=memory`
downloads MongoDB 8 once. If your `apps/api/.env` has a `CRON_SECRET`, it must now be empty or 32+ characters.

## Deployment phase: GitHub, CI/CD and hosting config (22 Dec 2026)

**What you asked:** make a repo on your GitHub and push the code (public), set up CI/CD with Jenkins plus
advice on what else to use, get the site ready for Vercel, and don't show Claude as a contributor.

**GitHub.** The repo is `PiyushKumar-Dev/Lock_in`, public. Every commit's author and committer is you, with
GitHub's private no-reply address (`…+PiyushKumar-Dev@users.noreply.github.com`) so your real email isn't
published, and no co-author or "generated by" lines. Before the first push the whole tree was checked: no
`.env`, no dev database, no keys or connection strings, none of your old tracker's data.

**Hosting choices** (full reasons in [deployment.md](deployment.md)): Vercel (website), Render free (API,
described in `render.yaml`), MongoDB Atlas M0 (database), Brevo (email), GitHub Actions (hourly job, because
Render's free plan sleeps).

**CI/CD.**

- `Jenkinsfile`: install → build shared → format/lint/typecheck in parallel → tests → build → dependency
  audit; on `main` only: Render deploy hook → Vercel CLI deploy → smoke test. A failed stage stops everything
  after it, so a broken build is never deployed.
- `jenkins/`: a Docker image (Jenkins LTS + Node 22 + plugins) and a compose file to run it on your PC.
  Jenkins polls GitHub every 5 minutes because your PC can't receive GitHub webhooks.
- GitHub Actions CI (`ci.yml`) stays as the always-on check for every push and pull request; it now reads
  the Node version from `.nvmrc` and also runs the production dependency audit.
- `hourly-tick.yml`: the hourly job from outside; `dependabot.yml`: weekly update pull requests.

**Decisions**

- **Only Jenkins deploys.** Render's auto-deploy is off (`autoDeployTrigger: 'off'`) and Vercel's Git deploys
  are off (`git.deploymentEnabled: false`), so code reaches users only after every check passed.
- **Smoke test waits for the real new version.** `/health` already reports the commit Render runs
  (`RENDER_GIT_COMMIT`), so the pipeline waits until it matches the commit it built, instead of guessing a
  sleep time.
- **Security review F12 done:** strict Content-Security-Policy in `vercel.json`, the inline dark-mode script
  allowed by its SHA-256 hash, plus a new web test (`csp.test.ts`) that fails if the script and hash drift
  apart. `sw.js` and `index.html` are never cached.

**Problems along the way**

- The `package-lock.json` on your PC still listed the old mongoose 8 / nodemailer 7 (from before the 17 Dec
  upgrade), which `npm ci` and the audit both reject. The lock file was regenerated from `package.json`;
  run `npm install` once on your PC after syncing.
- This cloud workspace has no Docker daemon or Jenkins, so the Jenkinsfile was checked by parsing it with
  the Groovy 2.4 compiler Jenkins uses (syntax OK) and by running each of its commands here; the first real
  run happens on your Jenkins.

**Tests:** 72 shared, 110 API, 47 web (new CSP test). Lint, typecheck and formatting clean.

### Live addresses (22 Dec 2026)

Website on Vercel: `https://lock-in-88ua.vercel.app` (project root `apps/web`). API on Render:
`https://lock-in-api.onrender.com`. `apps/web/vercel.json` now forwards `/api/*` there (it had a placeholder),
and the docs, `render.yaml` and `Jenkinsfile` comments use the real addresses. Until Jenkins is running, a new
commit goes live through Vercel's **Create Deployment** (branch `main`), since Vercel's own Git deploys are off.

### First live test and the email fix (22 Dec 2026)

A sign-up on the live site took over two minutes and Vercel gave up (502), although the account was created.
Cause: sign-up waited for the verification email, and **Render's free plan blocks the SMTP ports**, so the
connection hung until it timed out. Fixes:

- Sign-up now sends the verification email after answering (`afterResponse`, like forgot-password), so a
  slow or broken mail provider can never hold up or fail a sign-up.
- New `BREVO_API_KEY`: mail goes through Brevo's HTTPS API, which Render allows. SMTP stays as an option
  (for paid plans or other hosts) and now gives up after 10–20 seconds instead of minutes.
- New `test/mailer.test.ts` (Brevo request shape, sender parsing, never throws).

### Email codes instead of links (24 Dec 2026)

The reset email's button didn't open for Piyush: Brevo rewrites every link through its click tracker
(`…sendibt3.com`), which some networks and ad blockers block, and only Enterprise plans can turn that off.
Verify and reset emails now carry a **6-digit code** and no links; the code is typed on `/verify-email` or
`/reset-password` (forgot-password goes straight there with the email filled in). Codes are stored as an HMAC,
allow 5 guesses, and the API messages, OpenAPI docs and web banner say "code" instead of "link". Details and
the security reasoning: [security-review.md](security-review.md#follow-up-24-dec-2026-codes-instead-of-email-links).

### Full live-site check (24 Dec 2026)

Piyush asked for a check of the whole live site with throwaway accounts. Two test accounts (one on a desktop
screen, one on a phone screen) went through: landing page, sign-up (about 2.5 s now), first-run setup, Today
(add a block, mark it done, reload), tasks, week, month, progress, health, all settings tabs, profile edit,
data export, friend request and accept, notifications bell, creating a group, joining it by invite code, the
group feed and reactions, the friends activity feed, profiles, leaderboards, and sign out / sign in. No page
crashed and no API call failed. Both accounts were then deleted through **Settings → Account** (the same
`DELETE /api/v1/account` call), and signing in with them now fails as expected.

One bug found and fixed: **the best streak could get stuck too high.** When today reached the streak line
(say a single done block = 100%) and then dropped below it (more work planned), the profile kept "Best streak
1 day" for ever while the Progress page said 0. Cause: `refreshStreak` saved the best streak with `$max`,
counting today even though today isn't finished. Now the saved best only counts finished days (before today),
the live run is added on top when shown (`shownBestStreak` in `apps/api/src/lib/streak.ts`), and the Progress
summary, `/stats/streak`, `/me` and profiles all give the same number. New test in `planning.test.ts`.

Not bugs, for the record: every full page load asks `/auth/refresh` first, so signed-out pages show one 401
in the browser console (that is how the app learns you're signed out); and the leaderboards stay empty for
unconfirmed accounts by design.

### Deploys straight from GitHub (24 Dec 2026)

Piyush wanted the website to update from GitHub by itself instead of clicking **Create Deployment**. Now:

- `apps/web/vercel.json`: `git.deploymentEnabled` is `{ "*": false, "main": true }`, so every push to `main`
  deploys the site and other branches (Dependabot's) don't. Vercel's **Deployment Checks** (a dashboard
  setting) hold the switch-over until the GitHub Actions checks are green.
- `render.yaml`: `autoDeployTrigger: checksPass`, so Render deploys `main` after GitHub's checks pass. The
  existing service needs the same setting picked once in its dashboard (Auto-Deploy → After CI Checks Pass).
- `Jenkinsfile`: the two deploy stages now only run when the new `DEPLOY` parameter is ticked, so Jenkins
  doesn't deploy the same commit a second time; its smoke test waits up to 20 minutes for Render.
- `docs/deployment.md` explains the new flow and that the website and API go live a few minutes apart.

### Opening faster when the server is asleep (24 Dec 2026)

Piyush found the site slow to open. The website itself loads in about 0.25 s; the wait is Render's free plan,
which puts the API to sleep after ~15 idle minutes and needs up to a minute to wake. Two changes:

- **Public pages no longer wait for the API.** On every load the app used to ask `/auth/refresh` before it
  showed anything, even the landing and sign-in pages, so a sleeping API meant a spinner for up to a minute.
  Now it only asks when this browser has signed in before (the saved profile in `lockin-offline-user`,
  written on sign-in and cleared on sign-out). Everyone else gets the page at once (`AuthProvider.tsx`).
- **"Waking up the server…" note.** Every API call goes through `send()` in `api/client.ts`, which counts
  calls waiting longer than 3 s. `components/ServerWakeNotice.tsx` shows a note at the top of the screen
  while any are waiting, so a long wait reads as "the server is starting", not "the site is broken".
  Tests: `src/test/server-wake.test.tsx`.

Not done: a keep-awake ping. Render's 750 free hours a month are shared by every free service in the
workspace, and Piyush has several others there, so keeping this one awake all month could use them up.
That choice is Piyush's.

## Design refresh (24 Dec 2026)

_Replaced the same day by "Lock buddy" at the end of this file. The layout fixes stayed; the look did not._

Piyush asked for a UI/UX check, a catchier look, and research into the best colours first.

**Colour choice.** What the research showed:

- There is no single "best" colour. What makes a button stand out is contrast with what is around it, so the
  usual advice is a calm page with one saturated accent used sparingly.
- Trackers people know lean on one strong colour: TickTick and Habitify use blue.
- Our own problem: the old brand was green and gold, but green also means "done" and amber means "partly", so
  the brand and the statuses were competing.

The result is **ultramarine `#4326E8`** as the brand, **flame orange `#FF7A1A`** (close to its opposite on the
colour wheel) for the live moment only, deep **night `#160F3D`** for the sidebar, and a pale lilac page. Green is
now only "done" and red only "missed". Every value is a token at the top of `src/styles/index.css`; the old
`board` / `gold` names became `brand` / `flame`, and dark mode changes the tokens, not each component.

**What was wrong, and the fix:**

- Today was a ten-column table: on a phone you had to scroll sideways to reach a block's name. It is now a list
  (`BlockList.tsx`) with a one-tap tick; rarely used fields are under each block's arrow.
- Seven equal number boxes hid the answer to "what should I do now?". `DayHero.tsx` puts the current block,
  the time left and two buttons first.
- The timeline was unreadable on phones. It now scrolls sideways and opens at the current time.
- Today and Month were wider than a phone screen, so the whole page zoomed out. Fixed.
- Month goals are small cards on phones instead of a sideways-scrolling table.
- Dragging a block by its handle on a touch screen scrolled the page (`touch-none` was missing).
- Templates, copy-a-day and their date boxes are folded under **Reuse a plan**.

**The score lock** (`ScoreLock.tsx`) is the one signature element: the day's score is a padlock that closes at
100%. Visitors can try it on the landing page (`LiveDemo.tsx`).

**Type.** Inter was replaced by Archivo, self-hosted in one file; page titles and big numbers use its wide cut
(the `display` utility).

**Speed.** The signed-in pages are no longer part of the first download (`App.tsx`), which cut the first script
from about 165 kB to 131 kB compressed.

## Sharing, reports and country leaderboards (24 Dec 2026)

Piyush asked for a way to see the password while typing, Instagram-like profiles, progress shared with friends
or with everyone, and leaderboards for friends, country and the world, like Free Fire. Friends, requests,
privacy switches and the friends and global boards already existed, so this fills the gaps.

- **Show password:** `PasswordField` in `components/ui/Field.tsx` is a `TextField` with an eye button. Every
  password box uses it: sign in, sign up, reset, change password, delete account. It starts hidden.
- **Country:** `users.country` is a two-letter ISO code or null. People pick it themselves (Settings → Profile
  or the Country tab); it is never guessed. `packages/shared/src/countries.ts` holds the codes, and the browser
  supplies the names. Existing accounts have none and need no migration.
- **Country leaderboard:** `GET /leaderboards?scope=country` always uses your own country. It follows the
  global board's rule (public profiles, confirmed emails). `notListed` now says `no_country` or `not_public`.
- **Report:** `GET /users/:username/report?period=week|month` gives each day's score, the average, the days
  scored, the best day and the period before. The profile shows it with your own numbers underneath. It holds
  nothing the year heatmap didn't already show, so it follows the same switch (`showHeatmap`, now labelled
  "daily history").
- **Profiles** show what someone works on (`about`, from the setup questions; switch `showAbout`), their country
  and their main goal at the top. Your own profile has the "Who can see your progress" choice on it.
- **Find people** shows Friends, Request sent or Accept request instead of always offering Add friend.

**Two privacy gaps closed.** The settings page promised that with a private profile "nobody else sees your
profile or your place on leaderboards", but accepted friends still saw the numbers, and friends and group
boards still listed the person. Private now means only you: `canSeeStats` answers no, and the friends list,
feed, day plan and boards leave the progress out. Second, switching off "Today's day score" still showed
today's square in the heatmap; it is now left out there and in the report. Changing privacy or country clears
the board cache, so it takes effect at once.

## Made for each person (24 Dec 2026)

Piyush pointed out that the app still felt built for one kind of person. It now asks who you are, gives you no
ready-made days, and lets you decide what is in the menu.

- **Setup** is three short screens: what you do (student, working professional, athlete, artist, business, at
  home, something else) and what you're working on; what you want to keep up with; your main goal and who can
  see your progress. Everything can be skipped. Suggestions depend on the answers (NEET offers Biology), but
  nothing is chosen for you. Day start and the streak line moved out of setup; they keep their defaults and
  live in Settings → Day & goal.
- **Day formats** replace templates on screen. The four ready-made days are gone from the app and the API; the
  demo seed keeps private copies. You name a kind of day, build it, use it, duplicate it, change it, delete it.
  Days already planned are copies, so changing or deleting a format never alters them. Using a format on a
  planned day, and deleting a format, can both be undone.
- **Categories became sections of the menu.** Rather than add a second idea next to categories, a category can
  now have a place in the menu, an icon, and its own page with time spent, a list and notes. Blocks on Today in
  that category count towards it automatically.
- **Hide pages you don't use** (Settings → Menu & categories). Hiding Health also removes its numbers from Today
  and Week. Hiding deletes nothing.

**Existing accounts** need no migration. The new fields (`about`, `settings.hiddenPages`, and on categories
`icon`, `inSidebar`, `notes`, `items`) are optional and read as empty when missing, so older accounts keep every
page, category, format and day. Tests remove these fields from saved rows and check exactly that.

**Worth knowing:** `categoryPatch` is written out by hand instead of using zod's `.partial()`. In zod 4 a
`.default()` inside an optional field is still filled in, so renaming a category would have silently taken it
out of the menu. Deleting a category now also clears it from month goals.

## Lock buddy (24 Dec 2026)

Piyush didn't like the first redesign and said the real problem was bigger: he had stopped using the app himself
after a week. He chose "Lock buddy" from four researched designs.

**What makes it easy to come back**

- **One thing to press.** Today opens with the next block and a big lock. Pressing it starts a full-screen timer,
  and the block marks itself done at the end. No plan is needed: type "Guitar", press, and it lands on the day.
- **Planning is typing.** "Maths 45, Gym 6pm" makes two blocks. Yesterday's plan, last week's, or a day format
  can be used with one tap.
- **A missed evening costs seconds.** "Did you do it?" asks about unanswered blocks one at a time.
- **Something to keep.** Days in a row earn new locks (3, 7, 14, 30, 50, 100 days). They stay yours when a streak
  ends, colour the whole app, and are what friends see on the leaderboard.
- **It opens at once**, with the last plan it saved, while the free server wakes up.

**Two rules changed**

1. One missed day in any 7 doesn't end a streak. `STREAK_FREE_DAY = false` in `packages/shared/src/scoring.ts`
   brings back the old rule.
2. Starting late only costs points on blocks with a clock time.

**Also**

- The menu has three pages and the person's own categories; everything else is one step below them.
- Recharts is gone; the few charts are small SVGs. Colours come from the lock (`data-lock`).
- A plan that fails to load now says so. Before, it looked like an empty day.
- `settings.lock` is new. Accounts without it get the yellow lock, so no migration is needed.

**Found while checking the live site.** Reloading or closing the app within a second of opening it signed you out:
the server had already swapped the refresh token, the browser never received the new one, and the old one looked
stolen. The old token now works for one more minute while its replacement is unused (`refresh()` in
`auth/service.ts`), and the refresh request finishes even when the page closes (`keepalive`).
