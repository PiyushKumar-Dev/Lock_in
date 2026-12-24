# Architecture

## 1. The three parts

```mermaid
flowchart LR
  B[Browser<br/>React website] -- "/api/* (same origin)" --> V[Vercel<br/>serves the website + forwards /api]
  V -- "/api/v1/*" --> A[Render<br/>Express API]
  A -- Mongoose --> M[(MongoDB Atlas)]
  A -- SMTP --> E[Brevo email]
  G[GitHub Actions] -- "lint · typecheck · test" --> R[(your GitHub repo)]
  G -. "hourly cron tick (step 6)" .-> A
```

| Part    | Folder            | Runs on                               | Job                                                                                            |
| ------- | ----------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Website | `apps/web`        | Your browser (files served by Vercel) | Everything you see and click                                                                   |
| API     | `apps/api`        | A Node server (Render)                | Checks who you are, validates input, reads and writes the database, calculates official scores |
| Shared  | `packages/shared` | Imported by both                      | Data shapes (zod schemas), TypeScript types, date helpers and **the scoring rules**            |

Why a shared package? The website shows your score **instantly** while you edit, and the server
calculates the **official** score that leaderboards use. Both call the same `dayTotals()` function from
`packages/shared/src/scoring.ts`, so they can never disagree.

### One origin

The browser only ever talks to one address. In development Vite (port 5173) forwards `/api` to the
API on port 4000 (`apps/web/vite.config.ts`). In production Vercel does the same with a rewrite
(`apps/web/vercel.json`). Because of this the sign-in cookie is a normal first-party cookie, which
browsers handle reliably.

## 2. Life of a request

Example: you tick a task as done on the Tasks page.

1. **Click.** `TaskRow` calls `onPatch({ done: true })`.
2. **Optimistic update.** `useTaskActions()` (`apps/web/src/features/tasks/useTasks.ts`) immediately
   changes the task in every cached task list, so the tick shows at once.
3. **HTTP call.** `trackingApi.patchTask()` → `api()` in `apps/web/src/api/client.ts` sends
   `PATCH /api/v1/tasks/:id` with `Authorization: Bearer <access token>`.
4. **API middleware chain** (`apps/api/src/app.ts`), in order:
   - `pino-http` logs the request with a request id
   - `helmet` adds security headers, `cors` checks the origin
   - `express.json` reads the body (max 200 kB), `cookie-parser` reads cookies
   - `sanitize` strips any keys starting with `$` or containing `.` (blocks NoSQL injection)
   - the router: `requireAuth` checks the access token (and that it was not revoked by a password change or account deletion) and sets `req.user.id`;
     `validate({ params, body })` checks the input with the zod schema `taskPatch`
5. **Service.** `updateTask()` (`apps/api/src/modules/tasks/service.ts`) loads the task **by id and
   your user id** (you can never touch someone else's data), stamps `doneAt` in your time zone, saves it,
   and re-scores the affected days.
6. **Re-score.** `recomputeDay()` (`modules/scores/service.ts`) loads the day's blocks and tasks from the
   database, runs the shared `dayTotals()`, upserts a `DailyScore` row and refreshes your streak.
7. **Response.** The updated task as JSON. Any error anywhere becomes `{ code, message, fields? }` via
   `middleware/errorHandler.ts`.
8. **Back in the browser.** When the request settles, TanStack Query refetches the task lists, the day,
   stats and streak, so every page shows the server's numbers. If the request failed, the optimistic
   change is rolled back and a toast explains why.

## 3. Signing in (auth)

```mermaid
sequenceDiagram
  participant W as Website
  participant A as API
  participant D as MongoDB
  W->>A: POST /auth/login {email, password}
  A->>D: find user, bcrypt.compare
  A->>D: store sha256(refresh token), family, expiry
  A-->>W: { accessToken, user } + Set-Cookie lockin_rt (httpOnly)
  Note over W: access token kept in memory only (15 min)
  W->>A: GET /tasks (Authorization: Bearer …)
  A-->>W: 401 when the access token expired
  W->>A: POST /auth/refresh (cookie sent automatically)
  A->>D: revoke old token, store new one (same family)
  A-->>W: new accessToken + new cookie
  W->>A: retry GET /tasks
```

Details worth knowing:

- **Passwords** are hashed with bcrypt (cost 12). Five wrong passwords lock the account for 15 minutes.
  Login takes the same time whether or not the email exists, so attackers can't probe for accounts.
- **Access token**: a JWT signed with `JWT_ACCESS_SECRET`, valid 15 minutes, held in a JavaScript variable
  (never in localStorage, which any script on the page could read).
- **Refresh token**: random 32 bytes in the `lockin_rt` cookie (`HttpOnly`, `SameSite=Lax`, path
  `/api/v1/auth`, `Secure` in production). The database stores only its sha256 hash.
  Every refresh **rotates** it. Reusing an old one revokes the whole family,
  except within a minute while its replacement is unused (the page was closed before the answer arrived).
- **Page load**: `AuthProvider` calls `/auth/refresh` once. If the cookie is valid you are signed in
  without typing anything.
- **Many tabs**: refreshes are "single-flight" (one at a time) and use `navigator.locks` so two tabs don't
  both rotate the same cookie at once.
- **Email verification and password reset** use one-time random tokens, stored hashed with an expiry
  (48 hours and 30 minutes). A password reset signs out every device.

## 4. Data model (MongoDB collections)

Every document that belongs to a user has a `userId`, and every query includes it.

| Collection         | One document is…                                                                 | Key fields                                                                                                                          | Indexes (why)                                                                       |
| ------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `users`            | an account                                                                       | email, username, passwordHash, timezone, country, about, settings (dayStart, streakAt…), privacy, stats (currentStreak, bestStreak) | unique email, unique username; privacy + timezone indexes for later search and cron |
| `refreshtokens`    | one sign-in session token                                                        | tokenHash, family, expiresAt, revokedAt                                                                                             | unique tokenHash; TTL on expiresAt (Mongo deletes expired ones)                     |
| `authtokens`       | a verify-email or reset-password link                                            | tokenHash, type, expiresAt                                                                                                          | unique tokenHash; TTL on expiresAt                                                  |
| `categories`       | something a person keeps track of (Physics, Painting…)                           | name, color, icon, inSidebar, position, notes, items[]                                                                              | unique (userId, name), ignoring upper/lower case                                    |
| `templates`        | a day format: a kind of day someone saved                                        | name, blocks[]                                                                                                                      | unique (userId, name), ignoring case                                                |
| `days`             | one calendar day's plan                                                          | date `YYYY-MM-DD`, notes, blocks[] (embedded)                                                                                       | unique (userId, date)                                                               |
| `dailyscores`      | the official score of one day                                                    | date, score, credit, missed, done, total, plannedMin, qualifies                                                                     | unique (userId, date); (date, qualifies, userId) for leaderboards                   |
| `tasks`            | a to-do                                                                          | title, scope, priority, due, done/doneAt, missed/missedOn, budget                                                                   | (userId, due), (userId, missedOn), (userId, scope, done, priority)                  |
| `weekplans`        | a week's goals and per-day checklists                                            | monday, goals[], items[{day 0–6, title, done}]                                                                                      | unique (userId, monday)                                                             |
| `monthgoals`       | one goal for a month                                                             | month `YYYY-MM`, title, categoryId, target, deadline, status, progress                                                              | (userId, month)                                                                     |
| `friendships`      | one pair of people                                                               | pair, requester, addressee, status, blockedBy, acceptedAt                                                                           | unique pair; (requester, status), (addressee, status)                               |
| `groups`           | a group                                                                          | name, description, ownerId, inviteCode, members[{userId, role, joinedAt}]                                                           | unique inviteCode; members.userId                                                   |
| `activityevents`   | one feed item (100% day, streak milestone, best week, group join, goal achieved) | userId, type, payload, groupId, dedupeKey, createdAt                                                                                | unique dedupeKey (the hourly job can rerun safely); (userId, createdAt)             |
| `reactions`        | one person's 👏/🔥/💪 on one event                                               | eventId, userId, emoji                                                                                                              | unique (eventId, userId): one reaction per person per event                         |
| `notifications`    | one bell item                                                                    | userId, type, actorId, payload, read, dedupeKey                                                                                     | (userId, read, createdAt); unique dedupeKey; TTL: deleted after 90 days             |
| `foods`            | a saved food                                                                     | name, protein, kcal                                                                                                                 | unique (userId, name), ignoring case                                                |
| `dietdays`         | one day's meals                                                                  | date, water (litres), entries[{meal, name, protein, kcal}]                                                                          | unique (userId, date)                                                               |
| `routines`         | a named workout                                                                  | name, items[{name, detail}]                                                                                                         | unique (userId, name)                                                               |
| `workoutdays`      | one day's workout                                                                | date, entries[{name, detail, minutes, done}]                                                                                        | unique (userId, date)                                                               |
| `bodymeasurements` | waist/weight on a date                                                           | date, waist, weight                                                                                                                 | unique (userId, date)                                                               |
| `metrics`          | a daily number you track                                                         | name, unit, target, better (higher/lower), position                                                                                 | (userId, position)                                                                  |
| `metriclogs`       | one day's daily numbers                                                          | date, values {metricId: number}                                                                                                     | unique (userId, date)                                                               |

**Why are blocks embedded inside a day?** You always load and save a day as a whole, a day has at most
60 blocks, and keeping them together makes saving one day a single atomic write.

**Why a separate `dailyscores` collection?** Week, month, year and (later) leaderboard numbers need
every day's score. Reading one small row per day is far cheaper than loading and re-scoring every day's
blocks and tasks each time.

## 5. How scores flow

```mermaid
flowchart TD
  E[Any change: block status, task done/missed, template applied, day copied] --> R[recomputeDay userId, date]
  R --> L[load Day blocks + tasks scoring on that date + your settings]
  L --> T[shared dayTotals]
  T --> S[(DailyScore upsert)]
  S --> K[refreshStreak → User.stats]
  S --> Q[/stats/range · /stats/heatmap · /stats/summary/]
```

- A task scores on its **due date**, or on the day you marked it **missed** (`taskScoreDate()`).
  Moving a task's due date re-scores both the old and the new day.
- A day with nothing planned has **no** score (not 0%) and its `DailyScore` row is deleted.
- Week and month scores are not averages of daily percentages. They add up all credit, misses and items
  across the period and apply the same formula once (`periodScore()`), exactly like your old tracker.
- See [scoring.md](scoring.md) for the rules themselves.

## 5b. Leaderboards, feed and the hourly job (step 6)

```mermaid
flowchart TD
  C[node-cron every hour, or POST /internal/cron/tick] --> T[runTick]
  T --> F[finalise: for each person, every unfinished day up to yesterday in THEIR time zone]
  F --> R[recomputeDay + mark final]
  R --> E1[100% day event] & E2[best week event, on Sundays] & E3[streak milestone event 3/7/14/30/50/100]
  T --> K[8 PM local: streak at risk notification]
  T --> P[9 PM local: compare friends board with yesterday → X passed you]
  G[GET /leaderboards] --> L{cache hit? 60 s}
  L -- no --> B[computeBoard: one DailyScore query for everyone on the board]
  B --> CS[Consistency Score per person, ranks, change, 7-day line]
```

- **Consistency Score (CS)** = 0.7 × average day score + 0.3 × (counted days ÷ days so far × 100).
  Only **counted days** (at least 4 hours planned or 5 items) enter the average, so a 1-item 100% day
  can't game the board. You need **3 counted days** in the period for a rank ("Not ranked yet" before that).
- **Periods** are worked out per person in their own time zone: this week (from Monday), this month,
  or all time (from the day they joined). A person who joined mid-week is measured only from their join day.
- **Ties** go to the longer streak, then whoever signed up first. **Change** (▲/▼) compares with the same
  period before (last week, last month).
- **Who appears:** only confirmed emails. Friends board = you + friends. Group board = members (others get
  404). Global = public profiles only. Country = public profiles that chose
  the same country as you. Private people appear on no board but their own view, and not in search. Blocked people are
  removed from your view. Streak and the 7-day line are blank for people who switched those off.
- **Cache:** each board is kept for 60 seconds in a small in-memory LRU (`leaderboards/cache.ts`), so a busy
  board costs one database query a minute. The hourly job clears it.
- **Feed events** are only created when a day is **finalised** (the next morning), never while you are
  still ticking things off, so nobody gets a "100% day" and then loses it. Each event has a `dedupeKey`, so
  running the job twice never makes duplicates. The goal-achieved event is created right away.
- **Who sees an event:** friends and group-mates, and only if the author shares that number (100% day ↔ day
  score, streak ↔ streak, best week ↔ week score, goal ↔ main goal). Group joins are always shown.
- **Notifications** are polled by the website every 60 seconds (no WebSocket needed at this size).
  Notifications older than 90 days are deleted automatically.

## 6. The website's structure

- `src/main.tsx` starts React. `src/App.tsx` sets up TanStack Query, the router, toasts and auth, and
  lists every page (route).
- Signed-out pages: landing, login, signup, forgot/reset password, verify email.
- Signed-in pages live inside `AppShell`. The side menu has Today (Week, Month and Tasks under it), Progress,
  Friends (Leaderboard and Groups under it) and the person's own categories. The phone bar has Today, Progress,
  the lock, Friends and More. New accounts see the `/welcome` setup first.
- **The lock.** Pressing it starts a focus session (`features/focus/`), which marks its block done at the end.
  Ten locks (`packages/shared/src/locks.ts`): four are free, six are earned with a best streak of 3 to 100
  days. The server checks that you have earned the one you choose (`settings.lock`).
- **Opening fast.** The app opens with the saved profile and saved data, before the server has answered.
  `api()` makes the first requests wait for the session to be renewed.
- Each page lives in `src/features/<page>/`. Data access is in `src/api/*.ts`; each function there is
  one API call. Small reusable UI pieces are in `src/components/ui/`.
- **Editing pattern.** Text and numbers you type are kept as a local _draft_ and saved after a short pause
  or when you leave the field (`components/ui/Editable.tsx`). Saves are optimistic. On Today and Week a
  server answer is only applied if no newer edit is still on its way, so a slow reply can't undo what you
  just typed.
- **Theme.** Colours are CSS variables in `src/styles/index.css`. The accent is the colour of your lock
  (`data-lock` on `<html>`, brass yellow by default). Dark mode swaps the variables under a `.dark` class.

## 6b. Offline and installable (step 7)

```mermaid
flowchart LR
  B[Browser] -->|page and files| SW[Service worker sw.js]
  SW -->|online| N[Network]
  SW -->|offline| C[(Cache: index.html, /assets, icons)]
  B -->|data| Q[TanStack Query]
  Q -->|saved copy| L[(localStorage: days, streak, categories, tasks, stats, formats, numbers)]
  Q -->|changes while offline wait| M[Paused mutations → sent when online]
```

- The **service worker** only handles the website's own files. API answers are never cached by it, so it can
  never show someone else's data or stale private data from the server.
- The **saved query copy** (7 days, cleared on sign-out) lets Today show your last-seen plan offline.
- Opening the app offline uses a saved copy of your profile (no tokens). When the connection returns, the first
  request gets 401, the refresh cookie gives a new access token, and the request is retried, so it just carries on.
- Edits made offline wait in memory and are sent in order when you're back online. They are lost if the tab is
  closed before that (a known limit; a fully persistent queue would need every change to be described as data).

## 7. Where things run during development

`npm run dev` at the repo root builds `packages/shared`, then runs three watchers side by side:
shared (rebuilds on change), API (`tsx watch`, port 4000) and web (Vite, port 5173).
With `MONGODB_URI=memory` in `apps/api/.env` the API starts its own local MongoDB and keeps the data in
`apps/api/.data`, so you don't need to install MongoDB.

## 8. Testing

| Package | Command                      | What is tested                                                                                                                                               |
| ------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| shared  | `npm test -w @lockin/shared` | Schemas, date helpers, and the scoring rules at **100% coverage**, including a check against a verbatim copy of your old tracker's code on 5,000 random days |
| api     | `npm test -w @lockin/api`    | Every endpoint through real HTTP calls against a throwaway MongoDB: auth flows, ownership (user A can't see user B's data), scoring, stats                   |
| web     | `npm test -w @lockin/web`    | Pages rendered in a fake browser with a fake API: forms, optimistic updates, what gets sent                                                                  |
| e2e     | `npm run e2e`                | Step 7. A real Chrome clicks through the running site and API: sign up → plan → 100%, friend request → accept, create group → join by link                   |

CI (`.github/workflows/ci.yml`) runs formatting, lint, type checks, all tests and the build on every push,
plus a secret scanner (gitleaks).
