# Lock-in

Plan your day in time blocks, track honest progress, and stay consistent with friends, groups and leaderboards.

> Status: the website is feature-complete and ready to deploy. Accounts, the scoring engine, Today, Tasks, Week, Month, Progress, Health
> (nutrition, workouts, body, daily numbers), Settings, first-run setup, export, old-tracker import and account
> deletion, friends, profiles, privacy, groups, leaderboards, the activity feed, reactions, notifications and
> the hourly job, the landing page, the installable app (PWA, offline Today), celebrations, demo data and
> end-to-end tests are done. Deployment setup (Vercel, Render, Atlas, Jenkins CI/CD) is in [docs/deployment.md](docs/deployment.md).
> **New here? Start with [docs/README.md](docs/README.md)**: architecture, scoring rules, a build diary and a
> file-by-file walkthrough. The approved plan is [docs/PLAN.md](docs/PLAN.md).

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -- "/api/* (same origin)" --> V[Vercel<br/>static + rewrite]
  V -- "/api/v1/*" --> A[Render<br/>Express API]
  A -- Mongoose --> M[(MongoDB Atlas)]
  A -- SMTP --> E[Brevo email]
  G[GitHub Actions] -- "lint · typecheck · test" --> R[(repo)]
  G -. "hourly cron tick" .-> A
```

The browser only ever talks to one origin. In development Vite proxies `/api` to the API; in production a
Vercel rewrite does the same. That keeps the refresh cookie first-party (`HttpOnly; Secure; SameSite=Lax`).

### Monorepo

| Path              | What                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------ |
| `apps/api`        | Express 5 + TypeScript + Mongoose API (`/api/v1`), Swagger docs at `/api/docs`       |
| `apps/web`        | React 18 + Vite + Tailwind 4 + TanStack Query web app                                |
| `packages/shared` | zod schemas, TypeScript types and (from step 2) the scoring rules used by both sides |

## Run it locally

Needs **Node.js 22+**. No MongoDB install needed.

```bash
npm install
cp apps/api/.env.example apps/api/.env   # Windows PowerShell: Copy-Item apps\api\.env.example apps\api\.env
npm run dev
```

Then open <http://localhost:5173>. Before the first run, edit `apps/api/.env`:

- `MONGODB_URI=memory` starts a local dev database automatically (data kept in `apps/api/.data`).
  Or use `docker compose up -d` with the default `mongodb://127.0.0.1:27017/lockin`, or an Atlas connection string.
- `JWT_ACCESS_SECRET` = a random string of 32+ characters:
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

In development emails are not sent; verification and reset links are printed in the API terminal.

### Useful commands

| Command             | Does                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`       | API on :4000 and web on :5173 with hot reload                                        |
| `npm test`          | All tests (shared, API with in-memory MongoDB, web)                                  |
| `npm run lint`      | ESLint                                                                               |
| `npm run typecheck` | TypeScript in every workspace                                                        |
| `npm run format`    | Prettier                                                                             |
| `npm run build`     | Production builds of all three packages                                              |
| `npm run seed`      | Demo data: `demo@example.com` + 10 sample people, 30 days each (API must be running) |
| `npm run e2e`       | End-to-end browser tests (run `npx playwright install chromium` once first)          |

## Environment variables

### API (`apps/api/.env`)

| Variable                     | Required | Default                 | Notes                                                                         |
| ---------------------------- | -------- | ----------------------- | ----------------------------------------------------------------------------- |
| `NODE_ENV`                   |          | `development`           | `production` on Render                                                        |
| `PORT`                       |          | `4000`                  |                                                                               |
| `MONGODB_URI`                | yes      |                         | Atlas / local URI, or `memory` (dev only)                                     |
| `JWT_ACCESS_SECRET`          | yes      |                         | 32+ random characters                                                         |
| `ACCESS_TOKEN_TTL`           |          | `15m`                   | Access token lifetime                                                         |
| `REFRESH_TOKEN_DAYS`         |          | `7`                     | Refresh cookie lifetime (rotated on every use)                                |
| `APP_ORIGIN`                 |          | `http://localhost:5173` | Allowed CORS origin(s), comma-separated; first one is used in emails          |
| `COOKIE_SECURE`              | prod     | `false`                 | Must be `true` in production                                                  |
| `TRUST_PROXY`                |          | `0`                     | Proxies in front of the API (rate limits need the real IP)                    |
| `BREVO_API_KEY`              | prod     |                         | Send email via Brevo's HTTPS API (Render free blocks SMTP ports)              |
| `SMTP_HOST` … `SMTP_PASS`    | prod     |                         | Brevo SMTP. Empty = print emails to the console                               |
| `MAIL_FROM`                  |          | `Lock-in <no-reply@…>`  | Verified sender                                                               |
| `AUTH_RATE_LIMIT_MAX`        |          | `20`                    | Requests per IP per window on auth, change-password, delete-account, import   |
| `AUTH_RATE_LIMIT_WINDOW_MIN` |          | `15`                    |                                                                               |
| `API_RATE_LIMIT_MAX`         |          | `300`                   | Requests per IP per window on all of `/api/v1` (safety net)                   |
| `API_RATE_LIMIT_WINDOW_MIN`  |          | `1`                     |                                                                               |
| `API_DOCS`                   |          | on, off in production   | Serve `/api/docs` and `/api/openapi.json`                                     |
| `LOG_LEVEL`                  |          | `info`                  | pino level                                                                    |
| `CRON_ENABLED`               |          | `true`                  | Run the hourly job inside the API (step 6)                                    |
| `CRON_SECRET`                |          | (empty)                 | Lets a scheduler call `POST /internal/cron/tick`; empty = off; else 32+ chars |

### Web (`apps/web/.env`, optional)

| Variable        | Default                 | Notes                                                              |
| --------------- | ----------------------- | ------------------------------------------------------------------ |
| `VITE_API_BASE` | `/api/v1`               | Keep as is; dev proxy / Vercel rewrite                             |
| `VITE_SITE_URL` | `http://localhost:5173` | Public address, used in the canonical link and social-preview tags |

## API overview

All routes are under `/api/v1`, validated with zod, and errors are always `{ code, message, fields? }`.
**Full reference for all 123 endpoints:** <http://localhost:4000/api/docs> (generated from the code; see
[docs/api.md](docs/api.md)). Security review: [docs/security-review.md](docs/security-review.md).

| Method | Path                        | Notes                                                         |
| ------ | --------------------------- | ------------------------------------------------------------- |
| GET    | `/health`                   | Also at `/health` for Render's health check                   |
| POST   | `/auth/signup`              | Sends a verification email, signs you in                      |
| POST   | `/auth/login`               | 5 wrong passwords lock the account for 15 minutes             |
| POST   | `/auth/refresh`             | Rotates the httpOnly refresh cookie; reuse revokes the family |
| POST   | `/auth/logout`              |                                                               |
| POST   | `/auth/verify-email`        | One-time token, 48 h                                          |
| POST   | `/auth/resend-verification` |                                                               |
| POST   | `/auth/forgot-password`     | Always 200; link valid 30 min                                 |
| POST   | `/auth/reset-password`      | Signs out every device                                        |
| GET    | `/auth/me`                  | Bearer token                                                  |
| GET    | `/auth/username-available`  | `?u=`                                                         |

### Planning, tracking, health, account, social and community (steps 2–6, all need sign-in)

| Area                   | Endpoints                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Categories             | `GET/POST /categories`, `PUT /categories/order`, `GET/PATCH/DELETE /categories/:id`, `PUT /categories/:id/page`                                                                                                                                                                                                                               |
| Day formats            | `GET/POST /templates`, `POST /templates/from-day/:date`, `GET/PATCH/DELETE /templates/:id`                                                                                                                                                                                                                                                    |
| Days                   | `GET/PUT/PATCH /days/:date`, `POST /days/:date/blocks`, `PATCH/DELETE /days/:date/blocks/:id`, `POST /days/:date/blocks/reorder`, `POST /days/:date/blocks/:id/start`, `POST /days/:date/apply-template`, `POST /days/:date/copy-from/:src`                                                                                                   |
| Tasks                  | `GET /tasks?scope&status&sort&for&cursor`, `POST /tasks`, `GET/PATCH/DELETE /tasks/:id`, `POST /tasks/:id/done`, `/missed`, `/reopen`                                                                                                                                                                                                         |
| Weeks                  | `GET/PUT /weeks/:monday`                                                                                                                                                                                                                                                                                                                      |
| Month goals            | `GET /month-goals?month=YYYY-MM`, `POST /month-goals`, `POST /month-goals/carry`, `PATCH/DELETE /month-goals/:id`                                                                                                                                                                                                                             |
| Stats                  | `GET /stats/day/:date`, `/stats/streak`, `/stats/range?from&to`, `/stats/heatmap?year`, `/stats/summary`                                                                                                                                                                                                                                      |
| Account (step 4)       | `GET/PATCH /me`, `PATCH /me/settings`, `PATCH /me/privacy`, `PUT/DELETE /me/main-goal`, `POST /me/main-goal/achieve`, `/reopen`, `POST /me/onboarding`, `POST /auth/change-password`                                                                                                                                                          |
| Health (step 4)        | `GET/POST /foods`, `PATCH/DELETE /foods/:id`, `GET /diet?from&to`, `GET/PUT /diet/:date`, `GET/POST /routines`, `PATCH/DELETE /routines/:id`, `GET /workouts?from&to`, `GET/PUT /workouts/:date`, `GET /body?from&to`, `PUT/DELETE /body/:date`                                                                                               |
| Daily numbers (step 4) | `GET/POST /metrics`, `PATCH/DELETE /metrics/:id`, `GET /metric-logs?from&to`, `PUT /metric-logs/:date`                                                                                                                                                                                                                                        |
| Social (step 5)        | `GET /users/search?q&cursor`, `GET /users/:username`, `GET /users/:username/day/:date`, `GET /friends`, `GET /friends/requests?direction`, `GET /friends/blocked`, `POST /friends/requests`, `POST /friends/requests/:id/accept`, `/decline`, `DELETE /friends/requests/:id`, `DELETE /friends/:userId`, `POST/DELETE /friends/:userId/block` |
| Groups (step 5)        | `GET/POST /groups`, `GET /groups/invite/:code`, `POST /groups/join/:code`, `GET/PATCH/DELETE /groups/:id`, `POST /groups/:id/leave`, `POST /groups/:id/invite-code/rotate`, `DELETE /groups/:id/members/:userId`, `POST /groups/:id/members/:userId/make-owner`                                                                               |
| Leaderboards (step 6)  | `GET /leaderboards?scope=friends\|group\|global&groupId&period=week\|month\|all&cursor`                                                                                                                                                                                                                                                       |
| Feed (step 6)          | `GET /feed?scope=friends\|group&groupId&cursor`, `POST/DELETE /events/:id/react`                                                                                                                                                                                                                                                              |
| Notifications (step 6) | `GET /notifications?cursor`, `GET /notifications/unread-count`, `POST /notifications/read` (`{ids}` or `{all: true}`)                                                                                                                                                                                                                         |
| Internal (step 6)      | `POST /internal/cron/tick` (header `x-cron-secret`; 404 when `CRON_SECRET` is empty)                                                                                                                                                                                                                                                          |
| Your data (step 4)     | `GET /export`, `POST /import/legacy` (body up to 8 MB), `DELETE /account`                                                                                                                                                                                                                                                                     |

The full planned endpoint list is in [docs/PLAN.md](docs/PLAN.md#3-endpoint-list-apiv1).

## Security

helmet headers · strict CORS · auth rate limits · 200 kB body limit · NoSQL operator stripping + strict zod
schemas · bcrypt (cost 12) · access token in memory only · rotating, hashed, revocable refresh tokens ·
centralised error handler that never returns stack traces.

## Demo data

With `npm run dev` running, open a second terminal and run `npm run seed`. It prints the sign-in details
(`demo@example.com`, password `demo-password-123` or `DEMO_PASSWORD` from `apps/api/.env`). Everything it creates
is made up and generic; running it again resets those accounts only.

## Install as an app

In a production build the site is a PWA: Chrome/Edge show an "Install" button in the address bar, and on
phones "Add to Home screen". Today's plan stays readable offline and changes made offline are sent when the
connection returns (while the tab stays open).

## Deployment and CI/CD

Live: **<https://lock-in-88ua.vercel.app>** (API: <https://lock-in-api.onrender.com>).

Website on **Vercel**, API on **Render**, database on **MongoDB Atlas**, email through **Brevo**. Every push is
checked by **GitHub Actions**; once those checks pass, Vercel and Render deploy `main` by themselves.
**Jenkins** (`Jenkinsfile`, runs in Docker from `jenkins/`) runs the same checks and smoke-tests the live site
(it can also redeploy by hand with its DEPLOY option). An hourly GitHub Actions workflow runs the
hourly job. Step-by-step setup: **[docs/deployment.md](docs/deployment.md)**.
