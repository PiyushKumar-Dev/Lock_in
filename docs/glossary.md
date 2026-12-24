# Glossary

Short, plain definitions of the words used in these docs and in the code. Grouped by topic.

## The stack ("MERN")

- **MongoDB**: the database. It stores _documents_ (JSON-like objects) in _collections_ (like tables).
  In production we use **MongoDB Atlas**, Mongo's hosted cloud service.
- **Express**: a small Node.js library for building web servers. You register _routes_
  (`GET /api/v1/tasks`) and _middleware_ (functions that run before the route, like "check the login").
- **React**: the library that draws the website. The page is built from _components_ (functions that
  return HTML-like JSX) and re-draws itself when data changes.
- **Node.js**: runs JavaScript outside the browser. The API runs on Node.
- **TypeScript (TS)**: JavaScript with types. The compiler catches mistakes like passing a number where
  a date string is expected, before the code ever runs.

## Libraries

- **Mongoose**: the layer between Express and MongoDB. Each collection gets a _schema_ (fields, types,
  indexes) and a _model_ (`Task.find(...)`, `Task.create(...)`).
- **zod**: describes the shape of data (`title` is a string of 1 to 200 characters…) and checks it.
  The same zod schema validates a form in the browser and the request body on the server.
- **TanStack Query** (React Query): fetches data in the browser, caches it, refetches it when it may be
  stale, and handles loading and error states. Each piece of data has a _query key_ such as `['day', '2026-12-16']`.
- **Tailwind CSS**: styling by small class names (`rounded-lg p-4 text-sm`) written directly in the JSX.
- **dnd-kit**: drag and drop (reordering blocks on Today).
- **react-hook-form**: manages form state for the sign-up and login forms.
- **Vite**: the development server and bundler for the website. It reloads the page instantly when a file changes.
- **tsup**: bundles the API and the shared package into plain JavaScript.
- **Vitest**: the test runner. **Supertest** sends fake HTTP requests to the API in tests.
  **Testing Library** renders React components in tests and clicks around like a user.
  **mongodb-memory-server** starts a throwaway MongoDB for tests.
- **pino**: fast structured logging for the API.
- **helmet**: sets security headers on every response.
- **bcrypt**: hashes passwords so the real password is never stored.
- **Nodemailer**: sends emails (verification, password reset) through SMTP (Brevo in production).

## Concepts

- **Monorepo**: one repository holding several packages: `apps/api`, `apps/web`, `packages/shared`.
  **npm workspaces** link them so the web and API can `import ... from '@lockin/shared'`.
- **API**: the server's list of URLs the website calls. Ours are all under `/api/v1`.
- **Endpoint / route**: one URL + method, such as `PATCH /api/v1/tasks/:id`.
- **DTO** (data transfer object): the exact JSON shape the API sends back, such as `TaskDto`.
- **Schema validation**: checking that incoming data has the right shape before using it.
- **Index** (database): a sorted lookup structure that makes queries fast, like a book's index.
  A **unique index** also forbids duplicates (one `DailyScore` per user per date).
- **Upsert**: "update this row, or insert it if it doesn't exist yet".
- **JWT** (JSON Web Token): a signed string that proves who you are. Our **access token** lives 15 minutes
  and is kept only in the page's memory.
- **Refresh token**: a long random string in an **httpOnly cookie** (JavaScript can't read it, so a
  malicious script can't steal it). The browser sends it to `/auth/refresh` to get a new access token.
  It is **rotated** (replaced) on every use, and only its **hash** is stored in the database.
- **Token family**: all refresh tokens that came from one sign-in. If an old, already-used token shows up
  again, someone copied it, so the whole family is revoked and that device must sign in again.
- **Hash**: a one-way fingerprint of a value (sha256, bcrypt). You can check a value against it but not
  turn it back into the value.
- **Rate limit**: a cap on how many requests one IP may send (for example 20 sign-in attempts per 15 minutes).
- **CORS**: browser rule about which websites may call an API. Ours allows only the app's own origin.
- **Optimistic update**: the page shows your change immediately, before the server answers. If the
  server says no, the change is rolled back and a message is shown.
- **Debounce**: wait until the user stops typing for a moment before saving.
- **Time zone**: every user has one (for example `Asia/Kolkata`). "Today" always means today _in your
  time zone_, on the server too.
- **Day start**: the time your day plan begins (default 06:00). Blocks without a fixed time follow on from it.
- **Lock**: the padlock you press to start, and the picture friends see next to your name. More are earned with
  days in a row.
- **Free day**: one missed day in any 7 that doesn't end a streak.
- **Streak line** (`streakAt`): the score a day needs to count toward your streak (default 60%).
- **Cron**: a job that runs on a schedule (hourly tick, nightly cleanup) – arrives in step 6.
- **CI** (continuous integration): GitHub Actions runs lint, type checks, tests and the build on every push.
- **Lint**: automatic checks for bugs and style problems (ESLint). **Prettier** formats code the same way everywhere.
- **Code splitting / lazy loading**: the Progress page (with the chart library) is downloaded only when you open it,
  so the first page loads faster.
- **Main goal**: the one big goal shown at the top of every page with a countdown to its target date.
- **Daily numbers** (metrics): anything you count each day (pages read, steps, screen time), with an optional
  target and whether higher or lower is better. Logged on Today, summed on Week.
- **Day format**: a kind of day you built and saved (exam day, match day) to use again. The code and database call it a _template_.
- **Onboarding**: the short setup at `/welcome` that a new account sees once.
- **Dry run**: running the import without saving anything, to show a preview of what would come in.
- **Merge vs replace** (import): merge adds only what you don't have yet; replace deletes your plans, tasks
  and health data first, then imports.
- **Re-score**: recalculate stored day scores, e.g. after you change your day start (`rescoreAll()`).
- **Registry** (`models/registry.ts`): the list of every collection holding a user's data, so export, replace
  and delete-account never miss one.
- **Relation**: how you relate to someone: yourself, friends, request sent, request received, none, or blocked.
- **Profile visibility**: public (any signed-in person), friends only (default), or private (only you; friends see just your name and picture).
- **Report**: someone's week or month so far, day by day, on their profile. Part of their "daily history".
- **Invite code**: 6 characters (no look-alike letters) that let someone join a group; the owner can replace it.
- **Card** (`UserCardDto`): the minimum shown about a person in lists: name, username, picture.
- **Consistency Score (CS)**: the leaderboard number: 70% your average day score + 30% how many days you showed up.
- **Counted (qualifying) day**: a day with at least 4 hours planned or 5 items. Only these enter the leaderboard.
- **Finalise**: the hourly job re-scores a finished day one last time and marks it `final`; feed events come from this.
- **Cron**: a timer that runs a job on a schedule. `node-cron` runs ours every hour inside the API.
- **Dedupe key**: a unique label on an event or notification (e.g. `risk:<user>:<date>`) so a rerun can't create a copy.
- **LRU cache**: keeps the most recently used results in memory and throws out the oldest when full.
- **TTL index**: a MongoDB index that deletes documents automatically after a time (notifications after 90 days).
- **Polling**: asking the server again every so often (the bell checks every 60 seconds).
- **Infinite query**: a TanStack Query list that loads page after page ("Show more", "Older").
- **Sparkline**: a tiny line chart without axes, here the last 7 day scores on each leaderboard row.
- **PWA (Progressive Web App)**: a website that can be installed like an app and opens without a network.
- **Service worker**: a small script the browser runs beside the site; it can answer requests from a cache.
- **Web app manifest**: the JSON file that gives an installed app its name, colours and icons.
- **Open Graph tags**: `<meta property="og:…">` lines that decide the title and picture shown when a link is shared.
- **Canonical link**: tells search engines the one official address of a page.
- **Persisted query cache**: a copy of fetched data saved in the browser so it survives a reload or no network.
- **Seed script**: a script that fills a database with sample data for trying the app.
- **End-to-end (e2e) test**: a test that drives a real browser against the real running app.
- **Reduced motion**: a system setting for people who get unwell from animation; we skip confetti then.
- **OpenAPI**: a standard file format describing every endpoint of an API; Swagger UI turns it into a web page.
- **Swagger UI**: the interactive page at `/api/docs` where you can read and try every endpoint.
- **Atomic update**: a change the database makes in one step (e.g. `$inc`), so two requests at the same
  moment can't overwrite each other.
- **Race condition**: a bug that only shows when two things happen at nearly the same time.
- **Optimistic concurrency**: "write only if nothing changed since I read it; otherwise read again" (used when
  leaving a group).
- **Token revocation**: making already-issued tokens stop working early (`tokensValidAfter`).
- **`iat` (issued at)**: the time, in whole seconds, stored inside a JWT saying when it was made.
- **Timing attack / user enumeration**: learning whether an account exists from how an answer differs or how
  long it takes.
- **Mail-bombing**: making a site send many emails to someone's inbox; stopped by the one-link-per-minute rule.
- **Mass assignment**: sneaking extra fields (like `userId`) into a request so they get saved; zod drops them.
- **CSP (Content-Security-Policy)**: a header listing where a page may load scripts, styles and images from.
- **npm audit**: checks installed packages against a list of known security problems.
- **HMAC**: a hash mixed with a secret key; without the key you can't check guesses against it (used for email codes).
- **Click tracking**: an email provider replacing each link with its own redirect to count clicks.
