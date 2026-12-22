# Lock-in: architecture plan (v1, for approval)

Status: draft for review, 14 Dec 2026. No code is written until this is approved.
This file will be committed to the repo as `docs/PLAN.md` and kept up to date.

---

## 0. Changes I recommend against the spec (please confirm)

| #   | Spec says                 | I recommend                                                                                                                                            | Why                                                                                                                                                                |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Node.js 20                | **Node.js 22 LTS** (or 24 LTS)                                                                                                                         | Node 20 reached end-of-life in April 2026, so it no longer gets security fixes. Render and Vercel both support 22/24.                                              |
| 2   | Nightly job via node-cron | node-cron **plus** an hourly GitHub Actions schedule that calls `POST /api/v1/internal/cron/tick` with a secret header                                 | Render's free tier sleeps after ~15 min idle, so an in-process cron never fires at night. The tick is idempotent; node-cron still runs locally and on a paid plan. |
| 3   | "Nightly" = one run       | The job runs **hourly** and finalises "yesterday" for each user whose local midnight has just passed; the 8 PM streak-at-risk check uses the same tick | Every user has their own time zone, so there is no single "night".                                                                                                 |
| 4   | mongo-sanitize            | Small in-house sanitize middleware (strip keys starting with `$` or containing `.` from body/params) + zod `.strict()` on every input                  | `express-mongo-sanitize` breaks on Express 5 (`req.query` is read-only). Same protection, no abandoned dependency.                                                 |
| 5   | Email via Brevo or Resend | **Brevo SMTP** through Nodemailer to start                                                                                                             | Resend's free tier only mails your own address until you verify a domain; Brevo sends to anyone (300/day) with a verified sender. Switch is one env var later.     |
| 6   | (not in spec)             | `AuthToken` collection for email-verify and reset tokens; `stats` sub-document on User for streaks / best week                                         | Needed to implement the spec cleanly.                                                                                                                              |

Everything else follows your spec as written (React 18, Express, Mongoose, Atlas M0, Render, Vercel rewrite, SameSite=Lax cookie, etc.).

---

## 1. Folder structure

```
lock-in/
├─ apps/
│  ├─ api/
│  │  ├─ src/
│  │  │  ├─ app.ts                 # express app (no listen) – used by tests
│  │  │  ├─ server.ts              # listen + graceful shutdown + cron start
│  │  │  ├─ config/env.ts          # zod-validated process.env
│  │  │  ├─ db/connect.ts
│  │  │  ├─ middleware/            # auth, validate(zod), sanitize, rateLimit, errorHandler, notFound, requestId
│  │  │  ├─ lib/                   # jwt, password, tokens, mailer, logger(pino), cache(LRU), dates(tz), cursor
│  │  │  ├─ models/                # one file per Mongoose model (see §2)
│  │  │  ├─ modules/               # feature folders: router.ts + controller.ts + service.ts
│  │  │  │  ├─ auth/  users/  days/  templates/  categories/  tasks/
│  │  │  │  ├─ week/  month/  metrics/  health/  stats/  scores/
│  │  │  │  ├─ friends/  groups/  leaderboards/  feed/  notifications/
│  │  │  │  └─ data/ (import, export, delete account)  internal/ (cron tick)
│  │  │  ├─ jobs/                  # finaliseDay, streakAtRisk, leaderboardPassed
│  │  │  ├─ emails/                # verify.html, reset.html templates
│  │  │  └─ openapi/               # generated from zod (zod-to-openapi) → /api/docs
│  │  ├─ test/                     # vitest + supertest + mongodb-memory-server
│  │  ├─ scripts/seed.ts
│  │  ├─ .env.example
│  │  └─ package.json
│  └─ web/
│     ├─ public/                   # icons, og-image.png, manifest
│     ├─ src/
│     │  ├─ main.tsx  App.tsx  router.tsx
│     │  ├─ api/                   # fetch client (access token in memory, auto-refresh), query keys, hooks per resource
│     │  ├─ auth/                  # AuthProvider, ProtectedRoute
│     │  ├─ components/ui/         # Button, Input, Select, Dialog, Toast, Tabs, Ring, Skeleton, EmptyState, Avatar …
│     │  ├─ components/layout/     # Sidebar, BottomTabs, TopBar, MainGoalStrip, NotificationBell
│     │  ├─ features/
│     │  │  ├─ today/  progress/  week/  month/  tasks/  health/
│     │  │  ├─ settings/  onboarding/  friends/  profile/  groups/
│     │  │  ├─ leaderboard/  feed/  landing/  celebrations/
│     │  ├─ lib/                   # dates, format, confetti, offline queue
│     │  ├─ styles/                # tailwind.css, tokens (green + gold, light/dark)
│     │  └─ sw.ts                  # service worker (vite-plugin-pwa, injectManifest)
│     ├─ e2e/                      # Playwright: signup→onboarding→plan day; score→leaderboard; friend request→feed reaction
│     ├─ vercel.json               # /api/* rewrite + SPA fallback + security headers
│     ├─ .env.example
│     └─ package.json
├─ packages/
│  └─ shared/
│     ├─ src/
│     │  ├─ scoring.ts             # schedule + per-block + day/period totals + streaks + CS
│     │  ├─ schemas/               # zod: auth, day, block, task, week, month, health, social, privacy, legacy-import
│     │  ├─ types.ts               # z.infer types + API response types
│     │  ├─ time.ts                # HH:mm ↔ minutes, past-midnight, week bounds (Mon start)
│     │  └─ constants.ts           # limits, enums, emoji set, streak milestones
│     └─ test/scoring.test.ts      # 100% coverage gate
├─ docs/ PLAN.md  ARCHITECTURE.md
├─ .github/workflows/ ci.yml  cron.yml
├─ docker-compose.yml              # mongo:7 for local dev
├─ DEPLOY.md  README.md
├─ package.json                    # npm workspaces; scripts: dev, build, lint, typecheck, test, seed
├─ tsconfig.base.json  eslint.config.js  .prettierrc
└─ .husky/pre-commit               # lint-staged (eslint --fix, prettier)
```

Tooling: npm workspaces, TypeScript project references, `tsup` builds `shared` and `api`, Vite builds `web`.

---

## 2. Mongoose schemas and indexes

Conventions: every model has `timestamps: true`. Every user-owned model has `userId: ObjectId (ref User, required)` and **every query filters on `userId: req.user.id`** (enforced by a `scoped(Model, userId)` helper; tests try every route with another user's ids). Dates that mean "a calendar day" are strings `YYYY-MM-DD` in the owner's time zone; times are `HH:mm`.

### Accounts

```ts
User {
  email: String, lowercase, trim                    // unique
  passwordHash: String (select:false)               // bcrypt cost 12; null for Google-only
  googleId?: String                                 // sparse unique (feature flag)
  username: String  /^[a-z0-9_]{3,20}$/             // unique
  displayName: String (1–40), avatarUrl?, bio? (≤160)
  timezone: String (IANA, validated)
  emailVerified: Boolean = false
  failedLogins: Number = 0, lockedUntil?: Date
  onboardedAt?: Date
  settings: { dayStart:"06:00", streakAt:60, proteinTarget, kcalTarget, waterTarget }
  privacy: {
    profile: 'public'|'friends'|'private' = 'friends',
    showDayScore, showStreak, showWeekScore, showHeatmap, showMainGoal: Boolean = true,
    shareDayPlan: Boolean = false
  }
  mainGoal?: { title, targetDate, done=false, doneAt?, company? }
  stats: { currentStreak=0, bestStreak=0, bestWeekScore=0, lastFinalised?: 'YYYY-MM-DD' }  // server-maintained
  deletedAt?: Date
}
indexes: {email:1} unique · {username:1} unique · {googleId:1} unique sparse
         {'privacy.profile':1, emailVerified:1}         // global board / search eligibility
         {timezone:1}                                    // hourly cron fan-out

RefreshToken { userId, tokenHash, family: String, expiresAt, revokedAt?, replacedBy?, userAgent?, ip? }
  {tokenHash:1} unique · {userId:1} · {expiresAt:1} TTL(expireAfterSeconds:0)
  // reuse of a revoked token revokes the whole family (theft detection)

AuthToken { userId, type:'verify'|'reset', tokenHash, expiresAt, usedAt? }   // new (see §0)
  {tokenHash:1} unique · {userId:1, type:1} · {expiresAt:1} TTL
```

### Planning

```ts
Category  { userId, name (≤30), color '#RRGGBB', position }
  {userId:1, name:1} unique

Template  { userId?, name, isStarter:Boolean, blocks: [BlockTemplate] }
  BlockTemplate = { title, categoryId?, plannedMin, fixedStart?, notes? }
  {userId:1, name:1} unique · {isStarter:1}           // 4 starter templates have userId null

Day { userId, date, notes?, blocks: [Block] }          // embedded, max 60 blocks (validated)
  Block = { _id, title, categoryId?, plannedMin (1–1440), actualMin?, fixedStart?, startedAt?,
            status:'pending'|'done'|'partial'|'missed', notes?, position }
  {userId:1, date:1} unique

Task { userId, title, scope:'day'|'week'|'month'|'personal', priority:1|2|3, due?: date,
       done=false, doneAt?, missed=false, missedOn?: date, budget?: Number, notes? }
  {userId:1, due:1} · {userId:1, missedOn:1} · {userId:1, scope:1, done:1, priority:1}

WeekPlan { userId, monday: date, goals: [{_id, title, done}], days: [[{_id, title, done}] ×7] }
  {userId:1, monday:1} unique

MonthGoal { userId, month:'YYYY-MM', title, categoryId?, target?: String, deadline?: date,
            status:'not_started'|'in_progress'|'done'|'dropped', progress: 0–100 }
  {userId:1, month:1}

Metric    { userId, name, unit, target?, better:'higher'|'lower', position }
  {userId:1, name:1} unique
MetricLog { userId, date, values: Map<metricId, Number> }
  {userId:1, date:1} unique
```

### Health (never shared, never in feeds)

```ts
Food       { userId, name, protein, kcal }                       {userId:1, name:1} unique
DietDay    { userId, date, water (ml), entries:[{_id, foodId?, name, qty, protein, kcal, time?}] }
                                                                 {userId:1, date:1} unique
Routine    { userId, name, items:[{_id, exercise, sets?, reps?, weight?, durationMin?}] }
                                                                 {userId:1, name:1} unique
WorkoutDay { userId, date, entries:[{_id, routineId?, exercise, sets?, reps?, weight?, durationMin?, notes?}] }
                                                                 {userId:1, date:1} unique
BodyMeasurement { userId, date, weight?, waist? }                {userId:1, date:1} unique
```

### Scores

```ts
DailyScore { userId, date, score: Number|null, credit, missed, total, plannedMin,
             qualifies: Boolean, final: Boolean = false }
  {userId:1, date:1} unique           // upsert target, user heatmap, streaks
  {date:1, qualifies:1, userId:1}     // leaderboard aggregations by period
```

Upserted inside the same request whenever a Day's blocks or a Task's `due` / `done` / `missed` change (for every affected date). The cron marks `final:true`.

### Social

```ts
Friendship { requester, addressee, status:'pending'|'accepted'|'declined'|'blocked', blockedBy? }
  {requester:1, addressee:1} unique · {addressee:1, status:1} · {requester:1, status:1}
  // pair is stored once; service checks both directions

Group { name (≤40), description (≤200), ownerId, inviteCode (6 chars, A-Z2-9),
        members: [{ userId, role:'owner'|'member', joinedAt }] }        // max 50 validated
  {inviteCode:1} unique · {'members.userId':1}

ActivityEvent { userId, type:'perfect_day'|'streak'|'best_week'|'group_join'|'goal_achieved',
                payload: {...}, groupId?, dedupeKey }
  {userId:1, createdAt:-1} · {groupId:1, createdAt:-1} · {dedupeKey:1} unique   // cron can't double-post

Reaction { eventId, userId, emoji:'👏'|'🔥'|'💪' }
  {eventId:1, userId:1} unique

Notification { userId, type:'friend_request'|'friend_accepted'|'group_join'|'reaction'|'passed_you'|'streak_risk',
               payload, read=false }
  {userId:1, read:1, createdAt:-1} · {createdAt:1} TTL 90 days
```

---

## 3. Endpoint list (`/api/v1`)

All bodies/params/queries are validated by zod from `packages/shared`. Errors are always `{ code, message, fields? }`. Lists return `{ items, nextCursor }`. Auth = `Authorization: Bearer <access>` unless marked public.

### Health & docs

- `GET /health` (public) → `{ ok, db, version }` · `GET /api/docs` (Swagger UI)

### Auth (rate limited: 10/min/IP, 5 failed logins → 15-min lock)

- `POST /auth/signup` · `POST /auth/login` · `POST /auth/refresh` (cookie, rotates) · `POST /auth/logout`
- `POST /auth/verify-email` `{token}` · `POST /auth/resend-verification`
- `POST /auth/forgot-password` (always 200) · `POST /auth/reset-password` `{token, password}` (revokes all refresh tokens)
- `GET /auth/me` · `GET /auth/google`, `GET /auth/google/callback` (only if `FEATURE_GOOGLE=true`)
- `GET /auth/username-available?u=`

### Me / profile / settings

- `PATCH /me` (displayName, bio, avatarUrl, timezone, username) · `PATCH /me/settings` · `PATCH /me/privacy`
- `PUT /me/main-goal` · `POST /me/main-goal/achieve` (celebration + feed event) · `DELETE /me/main-goal`
- `POST /me/onboarding` (template choice, goal, privacy) · `POST /me/password` (change)

### Days & blocks

- `GET /days/:date` · `PUT /days/:date` (whole day, ordered blocks)
- `POST /days/:date/apply-template` `{templateId, mode:'replace'|'append'}`
- `POST /days/:date/copy-from/:src`
- `POST /days/:date/blocks` · `PATCH /days/:date/blocks/:id` · `DELETE /days/:date/blocks/:id`
- `POST /days/:date/blocks/reorder` `{ids:[]}`
- `POST /days/:date/blocks/:id/start` (startedAt = server now in user tz)

### CRUD resources (each: `GET` list, `POST`, `GET /:id`, `PATCH /:id`, `DELETE /:id`)

- `/tasks?scope&status&due_from&due_to&cursor` + `POST /tasks/:id/done`, `POST /tasks/:id/missed`, `POST /tasks/:id/reopen`
- `/templates` (+ `GET /templates/starters`) · `/categories` · `/metrics` + `GET/PUT /metric-logs/:date`
- `GET/PUT /weeks/:monday` (goals + 7 day lists)
- `/month-goals?month=YYYY-MM`
- `GET/PUT /diet/:date` · `/foods` · `GET/PUT /workouts/:date` · `/routines` · `/body-measurements?from&to`

### Stats (own data)

- `GET /stats/day/:date` (score + per-block breakdown: late, saved, lost, gaps)
- `GET /stats/range?from&to` (daily series + period score)
- `GET /stats/streak` (current, best, today's status vs line)
- `GET /stats/heatmap?year=`
- `GET /stats/summary` (rings: today / week / month with deltas)

### Social

- `GET /users/search?q=&cursor` (prefix on username; excludes private, blocked, unverified)
- `GET /users/:username` (public profile filtered by privacy + friendship) · `GET /users/:username/day/:date` (only if shareDayPlan and friends)
- `GET /friends` · `GET /friends/requests?direction=in|out`
- `POST /friends/requests` `{username}` · `POST /friends/requests/:id/accept` · `POST /friends/requests/:id/decline`
- `DELETE /friends/:userId` (unfriend) · `POST /friends/:userId/block` · `DELETE /friends/:userId/block`
- `GET /groups` (mine) · `POST /groups` · `GET /groups/:id` · `PATCH /groups/:id` (owner) · `DELETE /groups/:id` (owner)
- `POST /groups/join/:code` · `POST /groups/:id/leave` · `DELETE /groups/:id/members/:userId` (owner) · `POST /groups/:id/invite-code/rotate` (owner)
- `GET /leaderboards?scope=friends|group|global&groupId&period=week|month|all&cursor`
- `GET /feed?scope=friends|group&groupId&cursor`
- `POST /events/:id/react` `{emoji}` (upsert) · `DELETE /events/:id/react`
- `GET /notifications?cursor` · `GET /notifications/unread-count` · `POST /notifications/read` `{ids?|all:true}`

### Data

- `POST /import/legacy` (old HTML backup JSON, dry-run option returns a preview) · `GET /export` (all my data as JSON)
- `DELETE /account` `{password or confirm:"DELETE <username>"}` → removes every collection's rows for the user

### Internal

- `POST /internal/cron/tick` (header `x-cron-secret`; finalise days, streaks, milestones, streak-at-risk, "passed you")

---

## 4. Deployment plan

```
Browser ── https://lockin.app ──► Vercel (React SPA, CDN)
                                   │  rewrite /api/*  →  https://lockin-api.onrender.com/api/*
                                   ▼
                                Render web service (Express, Node 22)
                                   │  mongodb+srv (TLS)          │ SMTP
                                   ▼                             ▼
                                MongoDB Atlas M0             Brevo
GitHub Actions: ci.yml (PR) · deploy on merge to main · cron.yml (hourly tick)
```

1. **Atlas M0**: one cluster, database `lockin`, a DB user with readWrite on `lockin` only. Network access: Render's listed outbound IP ranges for the service's region (Render dashboard → service → Connect → Outbound); `0.0.0.0/0` only temporarily if those can't be used. Indexes are created by a `migrate:indexes` script on deploy (not `autoIndex` in prod).
2. **Render**: Web Service from the repo, root `apps/api`, build `npm ci && npm run build -w api`, start `node dist/server.js`, health check `/health`, `trust proxy` = 1 so rate limits see real IPs. Env vars set in dashboard. Auto-deploy on push to `main` (only after CI passes, via "Wait for CI" setting or a deploy hook from Actions).
3. **Vercel**: project root `apps/web`, framework Vite. `vercel.json` rewrites `/api/(.*)` → Render URL and everything else → `/index.html`; security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy). Because the browser only ever talks to the Vercel origin, the refresh cookie is first-party: `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`.
4. **CORS**: allow only `APP_ORIGIN` (prod domain + Vercel preview pattern if wanted). Requests via the rewrite are same-origin anyway; CORS is defence-in-depth.
5. **Email**: Brevo account, verify sender, SMTP creds into Render env. Links point to `APP_ORIGIN`.
6. **CI/CD (GitHub Actions)**:
   - `ci.yml` on every PR and push: `npm ci` → lint → typecheck → unit/API tests (mongodb-memory-server) → web tests → build → Playwright against a local stack.
   - Deploy: Vercel Git integration deploys previews per PR and production on `main`; Render deploy hook called from Actions after CI passes on `main`.
   - `cron.yml`: hourly `curl -X POST $API/internal/cron/tick -H "x-cron-secret: …"` (also wakes the Render instance).
7. **Custom domain**: add it in Vercel → Domains (A/CNAME records shown there), update `APP_ORIGIN` on Render and Brevo sender domain (SPF/DKIM) — DEPLOY.md will have the exact clicks.
8. **Secrets**: only in Render/Vercel/GitHub encrypted settings; `.env.example` documents every variable; `gitleaks` step in CI.
9. **Known free-tier limits** (documented in DEPLOY.md): Render cold start ~30–60 s after idle; Atlas M0 512 MB storage; Brevo 300 mails/day. The leaderboard LRU cache is per-instance, which is fine for a single free instance.

### Env vars (api)

`NODE_ENV, PORT, MONGODB_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, ACCESS_TTL=15m, REFRESH_TTL_DAYS=7, APP_ORIGIN, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, CRON_SECRET, FEATURE_GOOGLE, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, LOG_LEVEL`

### Env vars (web)

`VITE_API_BASE=/api/v1, VITE_FEATURE_GOOGLE, VITE_APP_NAME=Lock-in`

---

## 5. Build order (unchanged from your spec)

1. Scaffold, lint, Express + Mongo, /health, auth with tests
2. Shared scoring (100% tested), Today page, templates, categories
3. Tasks, Week, Month, Progress, stats, DailyScore upserts, streaks
4. Health, Settings, export / legacy import / delete account
5. Friends, profiles, groups, privacy
6. Leaderboards, feed, reactions, notifications, cron
7. Landing, dark mode, mobile, PWA, celebrations, seed data
8. Deploy (Atlas + Render + Vercel), CI/CD, custom domain, DEPLOY.md, live end-to-end check

## 6. Open items

- **Old tracker file**: Personal_Tracker.html did not come through with the request. I need it (or a sample JSON backup) before step 2 to check the scoring port against its real behaviour, and before step 4 to map the legacy import.
- **Where the code lives (decided 15 Dec 2026)**: in a local folder on your Windows PC (navashtra). I write all code there; you commit and push to GitHub yourself. Step 8 (CI/CD, Render/Vercel auto-deploy) starts once you have pushed the repo.
- **Domain**: needed only at step 8.
