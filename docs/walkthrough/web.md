# Walkthrough: `apps/web` (the website)

A React 18 + TypeScript single-page app built with Vite and styled with Tailwind 4. It talks to the API
only through `src/api/*`. Server data is cached by TanStack Query.

**How a page is organised:** each page has its own folder in `src/features/`. The page component fetches
data with `useQuery`, changes it with mutations (optimistic, with rollback), and is built from small
components in the same folder or in `src/components/ui/`.

## Start-up and routing

| File           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`   | (Step 7: title, description, canonical link, manifest, Open Graph and Twitter preview tags; `__SITE_URL__` is filled in at build time.) The single HTML page. React fills `<div id="root">`. A tiny script applies dark mode before the page paints so it doesn't flash white.                                                                                                                                                                                                                                                     |
| `src/main.tsx` | Loads fonts and CSS and renders `<App />`. In production builds it registers the service worker.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/App.tsx`  | Sets up TanStack Query (30-second freshness, no retries on 4xx errors), the router, toasts and auth. Lists every page: signed-out pages (landing, login, signup, forgot password) behind `GuestOnly`, reset/verify pages open to all, and signed-in pages inside `RequireAuth` + `AppShell`. New accounts first go to `/welcome` (`RequireOnboarded`). Tasks, Week, Month, Progress, Health, the step-4 Settings panels and onboarding are **lazy-loaded** (downloaded the first time you open them) to keep the first load small. |

## `src/api/` (talking to the server)

| File           | What it does                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client.ts`    | `api(path, options)`: adds the base path `/api/v1`, JSON headers and the `Bearer` access token; turns error responses into `HttpError` (with `code`, `message`, `fields`). On a 401 it refreshes the session once and retries. Refreshing is single-flight and uses `navigator.locks` so several tabs don't rotate the cookie at the same time. The access token lives only in a variable here. |
| `auth.ts`      | One function per auth endpoint (signup, login, logout, me, verify, forgot, reset, username check).                                                                                                                                                                                                                                                                                              |
| `planning.ts`  | `planningApi`: days, blocks, categories, templates, streak. `qk`: the query keys for these. `newId()`: makes a MongoDB-style id in the browser so optimistic rows keep the same id after saving.                                                                                                                                                                                                |
| `tracking.ts`  | `trackingApi`: tasks, week plans, month goals, stats (range, heatmap, summary). `tk`: their query keys.                                                                                                                                                                                                                                                                                         |
| `health.ts`    | `healthApi`: foods, diet days and ranges, routines, workouts, body, daily numbers and their logs. `hk`: their query keys.                                                                                                                                                                                                                                                                       |
| `social.ts`    | Step 5. `socialApi`: search, profiles, shared day, friends and requests, block, groups and invites. `sk`: their query keys.                                                                                                                                                                                                                                                                     |
| `community.ts` | Step 6. `communityApi`: leaderboards, feed, react/unreact, notifications, unread count, mark read. `ck`: their query keys.                                                                                                                                                                                                                                                                      |
| `account.ts`   | `accountApi`: your account (profile, settings, privacy, main goal, onboarding, change password, export, old-tracker import, delete account).                                                                                                                                                                                                                                                    |     |

## `src/auth/`

| File               | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthProvider.tsx` | Holds the signed-in user. On page load it tries `/auth/refresh` once (that's how you stay signed in). Exposes `useAuth()` with `status`, `user`, `signIn`, `setUser` (used after profile or settings changes), `signOut` and `clearSession` (forget the session without calling the server, used after deleting the account). When the session ends (sign-out, expired session, deleted account) it forgets the access token and clears all cached data. |
| `guards.tsx`       | `RequireAuth` sends signed-out visitors to `/login` (remembering where they were going); `GuestOnly` sends signed-in users from login/signup to `/today`; `RequireOnboarded` sends new accounts to the `/welcome` setup first (remembering where they were heading, e.g. an invite link).                                                                                                                                                                |

## `src/components/`

| File                                            | What it does                                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout/AppShell.tsx`                           | The frame around signed-in pages: side menu (desktop), bottom bar (phones), top bar with the **main goal bar** (goal, days left, "Achieved it"; links to Settings → Day & goal), notifications bell and account menu (theme toggle, sign out), and the "confirm your email" banner. |
| `layout/nav.tsx`                                | The menu items and their icons; `mobile: true` puts an item in the phone bottom bar.                                                                                                                                                                                                |
| `layout/NotificationBell.tsx`                   | Step 6. The bell: unread count (asks every 60 s), dropdown list (opens the right page and marks it read), "Mark all read". `describeNotification()` turns each type into a sentence.                                                                                                |
| `layout/AppShell.tsx` (step 7)                  | Also: the **offline banner**, the phone bar's **More** sheet (every page not in the bottom bar), and `<GoalCelebration/>`.                                                                                                                                                          |
| `celebrate/confetti.ts`                         | Step 7. A short confetti burst on a temporary canvas (no library). Skipped when the system asks for reduced motion.                                                                                                                                                                 |
| `celebrate/GoalModal.tsx`                       | Step 7. The "Main goal achieved!" dialog (native `<dialog>`, so Esc and focus work), with confetti.                                                                                                                                                                                 |
| `celebrate/GoalCelebration.tsx`                 | Step 7. `achieveAndCelebrate()` saves "achieved" and announces it; `<GoalCelebration/>` listens and shows the modal. Used by the top bar and Settings → Day & goal.                                                                                                                 |
| `social/InviteLink.tsx`                         | Step 7. Your profile link with a Copy button (setup step "Invite friends" and the empty leaderboard).                                                                                                                                                                               |
| `feedback/Toast.tsx`                            | Small pop-up messages (`toast.show('Saved')`, errors in red).                                                                                                                                                                                                                       |
| `ui/Button.tsx`                                 | Buttons in four styles (primary, secondary, ghost, danger) with a loading spinner.                                                                                                                                                                                                  |
| `ui/Field.tsx`                                  | Labelled form input with error text, wired for accessibility.                                                                                                                                                                                                                       |
| `ui/Alert.tsx`, `ui/Spinner.tsx`, `ui/Logo.tsx` | Message box, loading spinner, the Lock-in logo.                                                                                                                                                                                                                                     |
| `ui/Editable.tsx`                               | Inline editors that autosave: `EditableText`, `EditableNumber`, `TimeInput`. They keep a local _draft_ while you type and save after a short pause, on Enter, or when you leave the field, so a server reply never moves your cursor.                                               |
| `social/Avatar.tsx`                             | Step 5. A person's picture, or their initials on a green circle.                                                                                                                                                                                                                    |
| `ui/DateNav.tsx`                                | Previous / Today / next / date picker, plus `useDateParam()` which keeps the date in the address (`?date=`). Used by Health.                                                                                                                                                        |
| `ui/Checklist.tsx`                              | Editable checklist (tick, rename, remove, add), used for week goals and the per-day lists on Week.                                                                                                                                                                                  |

## `src/lib/` (helpers)

| File              | What it does                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cn.ts`           | Joins CSS class names, skipping empty ones.                                                                                                                                                                                                                  |
| `dates.ts`        | (Step 6: `timeAgo()` for "5 minutes ago".) `todayFor(timezone)`, and formatting: `longDate` ("Wednesday, 16 December 2026"), `shortDate` ("16 Dec"), `monthLabel`, `weekdayShort`, `clock` (minutes → "7:30 AM"), `relDay` ("Today"/"Yesterday"/"Tomorrow"). |
| `score.ts`        | Colours for scores: `scoreTone` (green at or above your streak line, amber above half of it, red below), `heatStep`/`heatStyle` (the 5-step green scale for the calendar and heatmap), `signed` (+5 / −3).                                                   |
| `forms.ts`        | Puts the server's field errors onto the right form inputs.                                                                                                                                                                                                   |
| `theme.ts`        | Reads and sets light/dark mode (saved in localStorage, defaults to your system setting).                                                                                                                                                                     |
| `useSyncedDoc.ts` | Step 4. Edits a whole document (a week plan, a day of meals or workouts) on screen at once and saves it with one PUT; a server reply is only applied if no newer edit is on its way.                                                                         |
| `timezones.ts`    | `detectedZone()` and the list of time zones (sign-up and Profile).                                                                                                                                                                                           |
| `useDebounced.ts` | A value that only updates after you stop changing it for a moment.                                                                                                                                                                                           |
| `useNow.ts`       | The current time, refreshed every minute (drives the "now" marker on Today).                                                                                                                                                                                 |
| `offline.ts`      | Step 7. What is saved for offline use (days, streak, categories, tasks; 7 days), the localStorage persister, the saved signed-in profile used to open the app offline (`offlineUser`, wiped on sign-out), and `useOnline()`.                                 |

## `src/styles/index.css`

Tailwind setup plus the colour tokens as CSS variables: board greens, gold, paper/surface, ink/muted,
lines, good/bad/warn, the heat scale (`--heat-0` … `--heat-4`) and the chart colour. The `.dark` block
redefines all of them for dark mode, so components never hard-code colours.

## `src/features/` (pages)

### auth

| File                                              | Page                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `AuthLayout.tsx`                                  | Shared frame for the sign-in pages.                                                                            |
| `LoginPage.tsx`                                   | Email + password; shows lockout and wrong-password messages from the server.                                   |
| `SignupPage.tsx`                                  | Name, username (live "available?" check), email, password; detects your time zone automatically.               |
| `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx` | Ask for a 6-digit reset code, then (email filled in) enter the code and the new password.                      |
| `VerifyEmailPage.tsx`                             | Type the 6-digit code from the email to confirm the address ("Enter code" in the banner); can send a new code. |

### home

| File              | Page                                                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LandingPage.tsx` | Step 7. The public front page: hero with a small static picture of a day, Plan / Track / Compete sections (small illustrations made of plain HTML, no real data), a closing call to action and a footer. |

### today

| File               | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TodayPage.tsx`    | (Step 7: confetti the moment the score reaches 100%.) The Today page: date navigation, the 7 readout cards, timeline, toolbar (add block, templates, copy a day, save as template), block table, the **Tasks panel**, and day notes. Calculates the live score with the shared `schedule()` + `dayTotals()` using the day's blocks **and the tasks scoring that day**. Shows an empty-day screen with your templates and the starters when there's no plan. |
| `useDay.ts`        | Loads one day and provides every change (add, edit, delete, reorder, start, replace) as an optimistic mutation with rollback. A server reply is applied only when it's the last edit still in flight. Afterwards refreshes streak, categories and stats.                                                                                                                                                                                                    |
| `BlockTable.tsx`   | The table of blocks: drag handle (dnd-kit), status, times (with "late" and free-gap hints), title, category, planned/actual minutes, fixed start, started at, saved/lost, Start, insert below, delete.                                                                                                                                                                                                                                                      |
| `Timeline.tsx`     | The coloured SVG bar of the day, with hour labels and the "now" marker; click a block to jump to it.                                                                                                                                                                                                                                                                                                                                                        |
| `Readout.tsx`      | One readout card (label, big value, small line; good/bad/now tones). Reused on Week, Month and Progress.                                                                                                                                                                                                                                                                                                                                                    |
| `DailyNumbers.tsx` | Step 4. Your daily numbers for this date (tick when on target) plus links to Protein and Exercise on Health.                                                                                                                                                                                                                                                                                                                                                |
| `DayNotes.tsx`     | The notes box, autosaved.                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### tasks

| File             | What it does                                                                                                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TasksPage.tsx`  | The Tasks page: add bar, scope tabs (All/Day/Week/Month/Personal), status tabs (Open/Done/All), sort, overdue count and open personal budget, list with "Load more" (filters live in the URL, so a refresh keeps them).                                                       |
| `TodayTasks.tsx` | The Tasks panel on Today; new tasks added there are due that day.                                                                                                                                                                                                             |
| `TaskRow.tsx`    | One task: done tick, editable title, overdue/missed chip, priority, scope, due date, budget (personal), Missed or Reopen, delete. `taskState()` works out open/today/overdue/done/missed.                                                                                     |
| `AddTask.tsx`    | The add bar, validated with the shared `taskInput` schema. Keeps focus so you can add several in a row.                                                                                                                                                                       |
| `useTasks.ts`    | (Step 7: delete waits 6 seconds behind an **Undo** toast before it is sent.) `useTaskActions()`: add/edit/delete with optimistic updates across **every** task list on screen, rollback on error, then refreshes tasks, days, stats and streak (scores change when tasks do). |

### week

| File           | What it does                                                                                                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WeekPage.tsx` | Week navigation (`?week=`), readouts, week goals, and 7 day cards (score, items done, tasks due, own checklist; each links to that day on Today). The whole week is saved on each change with a "newest edit wins" guard. |

| `WeekNumbers.tsx` | Step 4. Daily numbers for the week: one row per number, one column per day, plus a total (higher is better) or average (lower is better). |

### health

Private to you; never shared with friends, groups or feeds.

| File                | What it does                                                                                                                                                                                                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HealthLayout.tsx`  | Nutrition / Workouts tabs and the "only you can see this" note.                                                                                                                                                                                                       |
| `NutritionPage.tsx` | Protein, calories and water readouts against your targets; quick-add chips from your food list for the chosen meal; the day's entries table; add a row; copy yesterday's meals; water with "Add 250 ml"; a 7-day protein chart with your target line; your food list. |
| `WorkoutsPage.tsx`  | Readouts (done today, workout days and minutes this week, latest waist and weight); add a routine to today; the exercises table; body measurements with a waist/weight chart and table; your routines.                                                                |
| `MiniBarChart.tsx`  | Small Recharts bar chart with a dashed target line, used for protein.                                                                                                                                                                                                 |

### friends

| File              | What it does                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `FriendsPage.tsx` | Tabs: Friends (with today's score and streak where shared), Requests (accept, decline, cancel), Find people (search as you type), Blocked. |
| `PersonRow.tsx`   | One person in a list: picture, name (links to the profile), @username, extra info, buttons.                                                |
| `useSocial.ts`    | `useSocialAction()`: runs a friend/group action, shows a toast, refetches all social lists.                                                |

### profile

| File                | What it does                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ProfilePage.tsx`   | `/u/<username>`: header, the right friend button, shared numbers, main goal, link to a shared day plan, year heatmap. Shows only what the server sent (the server applies the privacy rules). |
| `SharedDayPage.tsx` | `/u/<username>/day/<date>`: a friend's plan for a day, read-only, with previous/next day.                                                                                                     |

### groups

| File                | What it does                                                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GroupsPage.tsx`    | Your groups, join with a code, create a group.                                                                                                                                                                               |
| `GroupPage.tsx`     | (Step 6: this week's group leaderboard and the group's activity.) One group: name and description (editable by the owner), invite code and copy link, members, owner controls (new code, make owner, remove), leave, delete. |
| `JoinGroupPage.tsx` | `/join/<code>`: preview of the group, then "Join group".                                                                                                                                                                     |

### leaderboard

| File                  | What it does                                                                                                                                                                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LeaderboardPage.tsx` | `/leaderboard`: Friends / Global / a group, This week / This month / All time (kept in the address so you can share it). `InviteFriends` is the "it's just you" state with a copyable profile link.                                                                        |
| `Board.tsx`           | The table: rank (🥇🥈🥉 for the top 3), picture, name, score, streak, ▲/▼ change, 7-day line; your row highlighted, and pinned to the bottom of the screen when it's scrolled away or on a later page (IntersectionObserver). 50 rows at a time. Reused on the group page. |
| `Sparkline.tsx`       | The 7-day line (SVG). Days without a score leave a gap; the values are read out for screen readers and on hover.                                                                                                                                                           |

### feed

| File       | What it does                                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Feed.tsx` | The activity list (Friends → Activity, and on each group page): what happened in words, time ago, and the 👏🔥💪 buttons. Reacting is optimistic (the count changes before the server answers, and is put back if it fails). "Older" loads more. |

### onboarding

| File                 | What it does                                                                                                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OnboardingPage.tsx` | (Step 7: new step 4 "Invite friends" with your copyable link.) `/welcome`, shown once to new accounts: day start and streak line, main goal (optional), privacy, first plan (a generic starter or blank). Saved in one `POST /me/onboarding`. |

### month

| File            | What it does                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MonthPage.tsx` | Month navigation (`?month=`), readouts, goals table (editable title, category, target, deadline, status, progress), add goal, carry over unfinished goals from last month, and a calendar coloured by daily score. |

### progress

| File               | What it does                                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ProgressPage.tsx` | Score rings, streak cards, the 30-day chart with a "Show as table" view, and the year heatmap with year paging. Data from `/stats/summary`, `/stats/range` and `/stats/heatmap`. |
| `ScoreRing.tsx`    | A ring meter for one score with ▲/▼ change vs the previous period.                                                                                                               |
| `DailyChart.tsx`   | The Recharts bar chart: one bar per day, a dashed "Streak 60%" line, hover tooltip with done/missed counts.                                                                      |
| `YearHeatmap.tsx`  | One square per day, one column per week, coloured on the green scale with a legend; each square links to that day. Opens scrolled to the newest weeks on small screens.          |

### settings

| File                  | What it does                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SettingsLayout.tsx`  | Settings frame with 8 tabs (scrolls sideways on phones).                                                                                            |
| `Card.tsx`            | A titled box used by the panels below.                                                                                                              |
| `useMe.ts`            | `useUpdateMe()`: saves part of your account, puts the fresh copy into `useAuth()` so every page updates, shows a toast.                             |
| `ProfilePanel.tsx`    | Display name, username, bio, picture link, time zone.                                                                                               |
| `DayGoalsPanel.tsx`   | Day start, streak line, protein/calorie/water targets (changing them re-scores past days), and the main goal (save, mark achieved, reopen, remove). |
| `NumbersPanel.tsx`    | Add, rename and delete daily numbers; set unit, target and whether higher or lower is better.                                                       |
| `PrivacyPanel.tsx`    | Who can see your profile (everyone, friends, just me) and switches for what they see.                                                               |
| `DataPanel.tsx`       | Download all your data; import an old tracker backup with a preview (dry run), then add or replace.                                                 |
| `AccountPanel.tsx`    | Email status (resend link), change password, delete account.                                                                                        |
| `CategoriesPanel.tsx` | Add, rename, recolour, reorder, delete categories.                                                                                                  |
| `TemplatesPanel.tsx`  | View, rename, edit and delete your saved templates.                                                                                                 |

## `src/test/`

| File                  | What it tests                                                                                                                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup.ts`            | Adds jest-dom matchers and cleans up after each test.                                                                                                                                                     |
| `auth-pages.test.tsx` | Sign-up and login forms: validation, server errors, redirects.                                                                                                                                            |
| `today.test.tsx`      | Today page with a fake API: starter templates, readouts, optimistic status change.                                                                                                                        |
| `util.tsx`            | Step 5. Shared test helpers: a signed-in test user, `server()` (fake API that records calls), `renderAt()`, `sent()`.                                                                                     |
| `social.test.tsx`     | Step 5. Friends list, requests, search and add, profiles (stranger, friend, not found), groups (create, owner vs member controls, invite link).                                                           |
| `community.test.tsx`  | Step 6. Leaderboard rows (medals, change, 7-day line, "not ranked yet"), switching board and period, the pinned "you" row, the "confirm your email" note and invite link, feed reactions, and the bell.   |
| `step7.test.tsx`      | Step 7. Landing page headings and links, the phone "More" menu, and no confetti with reduced motion. (The task Undo test is in `tracking.test.tsx`; the "Invite friends" setup step in `step4.test.tsx`.) |
| `step4.test.tsx`      | Onboarding, main goal bar, Day & goal settings, privacy switches, old-tracker import preview, change password, delete account, Nutrition, Health tabs, daily numbers on Today.                            |
| `tracking.test.tsx`   | Tasks page (add, tick done, personal budget), Today tasks panel, Week (goal saved via PUT), Month (status done → 100%, carry over), Progress (rings, deltas, streak, heatmap).                            |

## Config

| File                                        | What it does                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vite.config.ts`                            | (Step 7: two small plugins: one writes the list of built files and a version into `sw.js`, one fills `__SITE_URL__` in index.html from `VITE_SITE_URL`.) React + Tailwind plugins; in development forwards `/api` to `http://localhost:4000`; test settings (jsdom).                                                                                                                         |
| `vercel.json`                               | Production hosting on Vercel: install/build from the repo root, only `main` deploys (Vercel's Git deploys, other branches off), `/api/*` forwarded to the Render API, every other path to `index.html`, a strict Content-Security-Policy plus HSTS and other security headers, no caching for `sw.js`/`index.html`, a year of caching for `/assets/`. See [deployment.md](../deployment.md). |
| `.env.example`                              | `VITE_API_BASE=/api/v1` (keep as is) and the app name.                                                                                                                                                                                                                                                                                                                                       |
| `public/favicon.svg`                        | The tab icon.                                                                                                                                                                                                                                                                                                                                                                                |
| `public/sw.js`                              | Step 7. The service worker: saves the site's own files on install, serves pages network-first with the saved page as the offline fallback, serves `/assets/` from the cache, never touches `/api/`, deletes old caches on update.                                                                                                                                                            |
| `public/manifest.webmanifest`               | Step 7. Makes the site installable: name, colours, start page `/today`, icons, shortcuts.                                                                                                                                                                                                                                                                                                    |
| `public/icons/*.png`, `public/og-image.png` | Step 7. App icons (192, 512 and a "maskable" one with padding) and the 1200×630 social-preview picture.                                                                                                                                                                                                                                                                                      |
| `public/robots.txt`                         | Step 7. Lets search engines see the landing, sign-up and sign-in pages only.                                                                                                                                                                                                                                                                                                                 |
| `package.json`, `tsconfig.json`             | Dependencies, scripts (`dev`, `build`, `test`, `typecheck`) and TypeScript settings.                                                                                                                                                                                                                                                                                                         |
