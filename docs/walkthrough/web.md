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

| File           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client.ts`    | `api(path, options)`: adds the base path `/api/v1`, JSON headers and the `Bearer` access token; turns error responses into `HttpError` (with `code`, `message`, `fields`). On a 401 it refreshes the session once and retries. Every request goes through `send()`, which counts requests waiting over 3 s for the "Waking up the server" note (`serverWaking`, `SLOW_MS`). Refreshing is single-flight and uses `navigator.locks` so several tabs don't rotate the cookie at the same time. The access token lives only in a variable here. |
| `auth.ts`      | One function per auth endpoint (signup, login, logout, me, verify, forgot, reset, username check).                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `planning.ts`  | `planningApi`: days, blocks, categories, templates, streak. `qk`: the query keys for these. `newId()`: makes a MongoDB-style id in the browser so optimistic rows keep the same id after saving.                                                                                                                                                                                                                                                                                                                                             |
| `tracking.ts`  | `trackingApi`: tasks, week plans, month goals, stats (range, heatmap, summary). `tk`: their query keys.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `health.ts`    | `healthApi`: foods, diet days and ranges, routines, workouts, body, daily numbers and their logs. `hk`: their query keys.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `social.ts`    | Step 5. `socialApi`: search, profiles, shared day, friends and requests, block, groups and invites. `sk`: their query keys.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `community.ts` | Step 6. `communityApi`: leaderboards, feed, react/unreact, notifications, unread count, mark read. `ck`: their query keys.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `account.ts`   | `accountApi`: your account (profile, settings, privacy, main goal, onboarding, change password, export, old-tracker import, delete account).                                                                                                                                                                                                                                                                                                                                                                                                 |     |

## `src/auth/`

| File               | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthProvider.tsx` | Holds the signed-in user. A browser that was signed in opens the app **at once** with the profile it saved, and renews the session in the background; if the session has ended it signs out. Without a saved profile it starts signed out and asks nothing, so public pages never wait for a sleeping API. A server error keeps you signed in. Exposes `useAuth()`: `status`, `user`, `signIn`, `setUser`, `signOut`, `clearSession`. Also puts your lock's colour on the page. |
| `guards.tsx`       | `RequireAuth` sends signed-out visitors to `/login` (remembering where they were going); `GuestOnly` sends signed-in users from login/signup to `/today`; `RequireOnboarded` sends new accounts to the `/welcome` setup first (remembering where they were heading, e.g. an invite link).                                                                                                                                                                                       |

## `src/components/`

| File                                            | What it does                                                                                                                                                                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ServerWakeNotice.tsx`                          | 24 Dec 2026. "Waking up the server…" note at the top of the screen while any API call has waited over 3 s (the free Render plan sleeps when idle and takes up to a minute to wake).                                                   |
| `layout/AppShell.tsx`                           | The frame around signed-in pages: the side menu on wide screens or the phone bar, the offline banner, the "confirm your email" banner, the running timer, and the pop-ups for a reached goal and a newly earned lock.                 |
| `layout/nav.tsx`                                | The app's own pages and their icons, as plain data. `mobile: true` puts one in the phone bar; `page` marks the ones a person can hide.                                                                                                |
| `layout/useNav.ts`                              | This person's menu: the pages they kept, and the categories they added.                                                                                                                                                               |
| `layout/SideMenu.tsx`                           | The menu on wide screens.                                                                                                                                                                                                             |
| `layout/PhoneBar.tsx`                           | The bar on phones: Today, Progress, the lock in the middle, Friends, and More for every other page.                                                                                                                                   |
| `layout/PageHeader.tsx`                         | Title, one line under it, and room for controls.                                                                                                                                                                                      |
| `layout/PageTabs.tsx`                           | Tabs between related pages (week/month/tasks, friends/leaderboard/groups).                                                                                                                                                            |
| `layout/AccountMenu.tsx`                        | Your picture and its menu: profile, settings, light or dark, sign out.                                                                                                                                                                |
| `layout/RunningTimer.tsx`                       | The time left, on every page while you are locked in.                                                                                                                                                                                 |
| `lock/LockBuddy.tsx`                            | **The lock.** One SVG with a mood (ready, focus, happy, sleepy, shy), open or shut, in any of the ten looks.                                                                                                                          |
| `lock/LockButton.tsx`                           | The big lock you press.                                                                                                                                                                                                               |
| `lock/LockShelf.tsx`                            | All ten locks: use yours, see what the others take.                                                                                                                                                                                   |
| `lock/EarnedLock.tsx`                           | "You earned a new lock", once per lock and browser.                                                                                                                                                                                   |
| `lock/useLock.ts`                               | `applyLock()`: the lock's colour becomes the app's colour (`data-lock` on `<html>`).                                                                                                                                                  |
| `lock/useLocks.ts`                              | Your lock, your streak and changing the lock.                                                                                                                                                                                         |
| `lock/DayMark.tsx`                              | One day in the strip: a small lock, a percentage, the free day or nothing.                                                                                                                                                            |
| `ui/ConfirmButton.tsx`                          | A delete button that asks once, in place.                                                                                                                                                                                             |
| `layout/NotificationBell.tsx`                   | Step 6. The bell: unread count (asks every 60 s), dropdown list (opens the right page and marks it read), "Mark all read". `describeNotification()` turns each type into a sentence.                                                  |
| `celebrate/confetti.ts`                         | Step 7. A short confetti burst on a temporary canvas (no library). Skipped when the system asks for reduced motion.                                                                                                                   |
| `celebrate/GoalModal.tsx`                       | Step 7. The "Main goal achieved!" dialog (native `<dialog>`, so Esc and focus work), with confetti.                                                                                                                                   |
| `celebrate/GoalCelebration.tsx`                 | Step 7. `achieveAndCelebrate()` saves "achieved" and announces it; `<GoalCelebration/>` listens and shows the modal. Used by the top bar and Settings → Day & goal.                                                                   |
| `social/SharingChoice.tsx`                      | "Who can see your progress": Everyone, Friends only, Only me. Saves on tap. On your own profile and in Settings → Privacy.                                                                                                            |
| `social/CountryOptions.tsx`                     | The options of a country select (names from `lib/countries.ts`).                                                                                                                                                                      |
| `social/InviteLink.tsx`                         | Step 7. Your profile link with a Copy button (setup step "Invite friends" and the empty leaderboard).                                                                                                                                 |
| `feedback/Toast.tsx`                            | Small pop-up messages (`toast.show('Saved')`, errors in red).                                                                                                                                                                         |
| `ui/Button.tsx`                                 | Buttons in four styles (primary, secondary, ghost, danger) with a loading spinner.                                                                                                                                                    |
| `ui/Field.tsx`                                  | Labelled form input with error text, wired for accessibility. `PasswordField` adds the show/hide eye button.                                                                                                                          |
| `ui/Alert.tsx`, `ui/Spinner.tsx`, `ui/Logo.tsx` | Message box, loading spinner, the Lock-in logo.                                                                                                                                                                                       |
| `ui/Editable.tsx`                               | Inline editors that autosave: `EditableText`, `EditableNumber`, `TimeInput`. They keep a local _draft_ while you type and save after a short pause, on Enter, or when you leave the field, so a server reply never moves your cursor. |
| `social/Avatar.tsx`                             | Step 5. A person's picture, or their initials on a brand-coloured circle.                                                                                                                                                             |
| `ui/Checklist.tsx`                              | Editable checklist (tick, rename, remove, add), used for week goals and the per-day lists on Week.                                                                                                                                    |
| `ui/Sheet.tsx`                                  | A panel over the page: from the bottom on phones, in the middle on wide screens.                                                                                                                                                      |
| `ui/DayPicker.tsx, ui/StepNav.tsx`              | Going to another day; previous and next.                                                                                                                                                                                              |
| `ui/Charts.tsx`                                 | `Bars` and `TrendLine`, small hand-written SVG charts (Recharts was removed).                                                                                                                                                         |
| `ui/Facts.tsx`                                  | A row of numbers with labels.                                                                                                                                                                                                         |
| `ui/Empty.tsx`                                  | What a list shows when nothing is in it.                                                                                                                                                                                              |
| `ui/More.tsx, ui/Part.tsx`                      | Something folded away; a labelled part of a sheet.                                                                                                                                                                                    |
| `ui/Tick.tsx, ui/Check.tsx, ui/IconButton.tsx`  | The round tick, a tick box with a label, a small button that is only an icon.                                                                                                                                                         |

## `src/lib/` (helpers)

| File              | What it does                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cn.ts`           | Joins CSS class names, skipping empty ones.                                                                                                                                                                                                                  |
| `dates.ts`        | (Step 6: `timeAgo()` for "5 minutes ago".) `todayFor(timezone)`, and formatting: `longDate` ("Wednesday, 16 December 2026"), `shortDate` ("16 Dec"), `monthLabel`, `weekdayShort`, `clock` (minutes → "7:30 AM"), `relDay` ("Today"/"Yesterday"/"Tomorrow"). |
| `forms.ts`        | Puts the server's field errors onto the right form inputs.                                                                                                                                                                                                   |
| `theme.ts`        | Reads and sets light/dark mode (saved in localStorage, defaults to your system setting).                                                                                                                                                                     |
| `parsePlan.ts`    | Turns "Maths 45, Gym 6pm" into blocks.                                                                                                                                                                                                                       |
| `hours.ts`        | Minutes the way people say them ("1 h 30 min").                                                                                                                                                                                                              |
| `pages.ts`        | Whether someone hid a page.                                                                                                                                                                                                                                  |
| `useWide.ts`      | True on wide screens.                                                                                                                                                                                                                                        |
| `useDateParam.ts` | The day in the address (`?date=`).                                                                                                                                                                                                                           |
| `useSyncedDoc.ts` | Step 4. Edits a whole document (a week plan, a day of meals or workouts) on screen at once and saves it with one PUT; a server reply is only applied if no newer edit is on its way.                                                                         |
| `timezones.ts`    | `detectedZone()` and the list of time zones (sign-up and Profile).                                                                                                                                                                                           |
| `useDebounced.ts` | A value that only updates after you stop changing it for a moment.                                                                                                                                                                                           |
| `useNow.ts`       | The current time, refreshed every minute (drives the "now" marker on Today).                                                                                                                                                                                 |
| `offline.ts`      | Step 7. What is saved for offline use (days, streak, categories, tasks; 7 days), the localStorage persister, the saved signed-in profile used to open the app offline (`offlineUser`, wiped on sign-out), and `useOnline()`.                                 |

## `src/styles/index.css`

Tailwind plus the colours as CSS variables: `accent` (your lock's colour, with a darker `accent-edge` and a pale
`accent-soft`), `ink`, `muted`, `paper`, `surface`, `line`, and `good` / `warn` / `bad`, which are only used for
results. `[data-lock='…']` swaps the accent for each lock and `.dark` redefines everything for dark mode, so
components never hard-code a colour. The font is Gabarito for headings (`display`) and text alike.

## `src/features/` (pages)

### auth

| File                                              | Page                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `AuthLayout.tsx`                                  | Shared frame for the sign-in pages. The lock covers its eyes while a password box has the cursor.              |
| `LoginPage.tsx`                                   | Email + password; shows lockout and wrong-password messages from the server.                                   |
| `SignupPage.tsx`                                  | Name, username (live "available?" check), email, password; detects your time zone automatically.               |
| `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx` | Ask for a 6-digit reset code, then (email filled in) enter the code and the new password.                      |
| `VerifyEmailPage.tsx`                             | Type the 6-digit code from the email to confirm the address ("Enter code" in the banner); can send a new code. |

### home

| File              | Page                                                                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LandingPage.tsx` | The public front page: the live demo first, then planning by typing, the locks a streak earns, a sample leaderboard, and a closing call to action. Sample names only. |
| `LiveDemo.tsx`    | The lock on the front page, working: press it, a short sample session runs, a day fills in, and the lock changes as the days add up. Nothing is saved or sent.        |

### today

| File                              | What it does                                                                                                                                                                                                                                             |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TodayPage.tsx`                   | Today leads with the lock and the week strip; the plan, tasks, daily numbers and notes follow. Other dates show just their plan. If the plan can't load it says so, instead of looking like an empty day.                                                |
| `useDay.ts`                       | Loads one day and provides every change (add, edit, delete, reorder, start, replace) as an optimistic mutation with rollback. A server reply is applied only when it's the last edit still in flight. Afterwards refreshes streak, categories and stats. |
| `useDayScore.ts`                  | The day with its score worked out in the browser, by the same shared rules as the server.                                                                                                                                                                |
| `moment.ts`                       | Which block is on now, next, or was planned for earlier; and which ones nobody answered.                                                                                                                                                                 |
| `WeekStrip.tsx`                   | Seven days as a chain of locks.                                                                                                                                                                                                                          |
| `PlanCard.tsx, ProgressLine.tsx`  | The plan as a list to tick, how far you are, and the plan menu (copy, save as a day format, rearrange).                                                                                                                                                  |
| `QuickAdd.tsx`                    | The box you type a plan into.                                                                                                                                                                                                                            |
| `EmptyPlan.tsx`                   | No plan yet: type one, or take an earlier day's plan or a day format with one tap.                                                                                                                                                                       |
| `BlockSheet.tsx, ArrangeList.tsx` | Everything about one block; dragging blocks into order.                                                                                                                                                                                                  |
| `CatchUp.tsx`                     | "Did you do it?" for blocks nobody answered, one question at a time.                                                                                                                                                                                     |
| `Timeline.tsx`                    | The day as a coloured bar, under "See the day as a timeline". Click a block to open it.                                                                                                                                                                  |
| `DailyNumbers.tsx`                | Step 4. Your daily numbers for this date (tick when on target) plus links to Protein and Exercise on Health.                                                                                                                                             |
| `DayNotes.tsx`                    | The notes box, autosaved.                                                                                                                                                                                                                                |

### focus (locking in)

| File                            | What it does                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NextUp.tsx`                    | The one thing to do now, with the lock to press. Also "something else", which needs no plan.                   |
| `FocusPage.tsx`                 | `/focus`: the full-screen timer. Keeps the screen awake, pauses, adds five minutes, ends early.                |
| `session.ts`                    | The running session, kept in localStorage. It stores times, not a countdown, so closing the tab loses nothing. |
| `useSession.ts`, `useLockIn.ts` | Reading and ending the session; starting one with the opening effect.                                          |
| `HowDidItGo.tsx`                | Yes / Partly / No, when the time ran out while the app was closed.                                             |
| `sound.ts`, `useTabTitle.ts`    | The sound at the end; the time left in the tab's title.                                                        |

### tasks

| File             | What it does                                                                                                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TasksPage.tsx`  | Filters live in the address, so a refresh keeps them. "Load more" for long lists.                                                                                                                                                                                             |
| `TodayTasks.tsx` | The Tasks panel on Today; new tasks added there are due that day.                                                                                                                                                                                                             |
| `TaskRow.tsx`    | One task: a round tick and its name. Pressing it opens a sheet with everything else. `taskState()` works out open/today/overdue/done/missed.                                                                                                                                  |
| `AddTask.tsx`    | The add bar, validated with the shared `taskInput` schema. Keeps focus so you can add several in a row.                                                                                                                                                                       |
| `useTasks.ts`    | (Step 7: delete waits 6 seconds behind an **Undo** toast before it is sent.) `useTaskActions()`: add/edit/delete with optimistic updates across **every** task list on screen, rollback on error, then refreshes tasks, days, stats and streak (scores change when tasks do). |

### week

| File           | What it does                                                                                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WeekPage.tsx` | `?week=`: days locked, score, week goals and seven day cards with their own checklist. The whole week is saved on each change; the newest edit wins. |

| `WeekNumbers.tsx` | Step 4. Daily numbers for the week: one row per number, one column per day, plus a total (higher is better) or average (lower is better). |

### health

Private to you; never shared with friends, groups or feeds.

| File                | What it does                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `HealthLayout.tsx`  | Food / Workouts tabs, the day picker and the "only you can see this" note.                                             |
| `NutritionPage.tsx` | Protein, calories and water against your targets, quick-add from your food list, the day's entries, a week of protein. |
| `Amount.tsx`        | An amount with its target as a bar.                                                                                    |
| `WorkoutsPage.tsx`  | Add a routine to a day, the exercises, body measurements with a trend line, your routines.                             |

### friends

| File              | What it does                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `FriendsPage.tsx` | Tabs: Friends (with today's score and streak where shared), Requests (accept, decline, cancel), Find people (search as you type), Blocked. |
| `PersonRow.tsx`   | One person in a list: picture, name (links to the profile), @username, extra info, buttons.                                                |
| `useSocial.ts`    | `useSocialAction()`: runs a friend/group action, shows a toast, refetches all social lists.                                                |

### profile

| File                | What it does                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReportCard.tsx`    | This week or this month: a column per day, and a small table with their numbers above yours.                                                                                                  |
| `ProfilePage.tsx`   | `/u/<username>`: header, the right friend button, shared numbers, main goal, link to a shared day plan, year heatmap. Shows only what the server sent (the server applies the privacy rules). |
| `SharedDayPage.tsx` | `/u/<username>/day/<date>`: a friend's plan for a day, read-only, with previous/next day.                                                                                                     |

### groups

| File                | What it does                                                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GroupsPage.tsx`    | Your groups, join with a code, create a group.                                                                                                                                                                               |
| `GroupPage.tsx`     | (Step 6: this week's group leaderboard and the group's activity.) One group: name and description (editable by the owner), invite code and copy link, members, owner controls (new code, make owner, remove), leave, delete. |
| `JoinGroupPage.tsx` | `/join/<code>`: preview of the group, then "Join group".                                                                                                                                                                     |

### leaderboard

| File                  | What it does                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LeaderboardPage.tsx` | `/leaderboard`: Friends / your country / Global / a group, This week / This month / All time (kept in the address so you can share it). `InviteFriends` is the "it's just you" state with a copyable profile link. |
| `Podium.tsx`          | The first three, with their locks.                                                                                                                                                                                 |
| `Board.tsx`           | Rows from fourth place down: rank, lock, name, streak, change, 7-day line, score. Your own row is highlighted and pinned when it is off screen.                                                                    |
| `Sparkline.tsx`       | The 7-day line (SVG). Days without a score leave a gap; the values are read out for screen readers and on hover.                                                                                                   |

### feed

| File       | What it does                                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Feed.tsx` | The activity list (Friends → Activity, and on each group page): what happened in words, time ago, and the 👏🔥💪 buttons. Reacting is optimistic (the count changes before the server answers, and is put back if it fails). "Older" loads more. |

### sections (a person's own categories)

| File                                            | What it does                                                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CategoryPage.tsx`                              | `/c/:id`, one category's page: time spent, "I did this" / "Plan it for today", a list, notes and the latest blocks.                              |
| `useCategories.ts`                              | The one list behind the menu, pickers and Settings, with add, edit, reorder and delete. Adding a name you already have puts it back in the menu. |
| `AddCategory.tsx`                               | Name and icon form, used in the menu and in Settings.                                                                                            |
| `IconPicker.tsx`, `CategoryIcon.tsx`, `look.ts` | Choosing and showing an icon; the quick-pick icons and the colours handed out in turn.                                                           |

### formats (kinds of day)

| File               | What it does                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `FormatPicker.tsx` | `FormatPicker` for a planned day (use, or add to the end) and `EmptyDayFormats` for an empty one. |
| `useReusePlan.ts`  | Puts a day format or another day's plan on a date. Undo brings back what was there.               |

### onboarding

| File                 | What it does                                                                                                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OnboardingPage.tsx` | `/welcome`, shown once. Four screens: what you do, what you want to keep up with, your goal and who can see your progress, and picking a lock. Every question can be skipped. Saved in one request, plus one for the lock if it isn't the yellow one. |
| `AboutFields.tsx`    | The "what do you do / what are you working on" questions, shared with Settings → Profile.                                                                                                                                                             |

### month

| File                               | What it does                                                |
| ---------------------------------- | ----------------------------------------------------------- |
| `MonthPage.tsx`                    | `?month=`: the numbers, the calendar and the goals.         |
| `MonthCalendar.tsx`                | The month as a grid that fills up with locks.               |
| `MonthGoals.tsx, useMonthGoals.ts` | The goals, their sheet, and bringing unfinished ones along. |

### progress

| File               | What it does                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `ProgressPage.tsx` | The streak with your locks, today / this week / this month against the line, the last 30 days (also as a table) and the year. |
| `StreakCard.tsx`   | Days in a row, how far the next lock is, all your locks.                                                                      |
| `ScoreMeter.tsx`   | One score as a bar with the line on it.                                                                                       |
| `DailyChart.tsx`   | 30 days of columns with the streak line, drawn by hand (`ui/Charts.tsx`); each column links to its day.                       |
| `YearHeatmap.tsx`  | One square per day in three looks: no plan, under the line, locked. Each links to its day.                                    |

### settings

| File                  | What it does                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SettingsLayout.tsx`  | A list of sections on phones, the same list on the left on wide screens.                                                                               |
| `Card.tsx`            | A titled box used by the panels below.                                                                                                                 |
| `useMe.ts`            | `useUpdateMe()`: saves part of your account, puts the fresh copy into `useAuth()` so every page updates, shows a toast.                                |
| `ProfilePanel.tsx`    | Display name, username, bio, picture link, time zone.                                                                                                  |
| `LockPanel.tsx`       | Choosing your lock.                                                                                                                                    |
| `DayGoalsPanel.tsx`   | Day start, streak line, protein/calorie/water targets (changing them re-scores past days), and the main goal (save, mark achieved, reopen, remove).    |
| `NumbersPanel.tsx`    | Add, rename and delete daily numbers; set unit, target and whether higher or lower is better.                                                          |
| `PrivacyPanel.tsx`    | Who can see your profile (everyone, friends, just me) and switches for what they see.                                                                  |
| `DataPanel.tsx`       | Download all your data; import an old tracker backup with a preview (dry run), then add or replace.                                                    |
| `AccountPanel.tsx`    | Email status (resend link), change password, delete account.                                                                                           |
| `CategoriesPanel.tsx` | "Menu & categories": add, rename, recolour, reorder and delete your categories, choose which show in the menu, and tick the app pages you want to see. |
| `AboutPanel.tsx`      | Change what you do and what you're working on. Shown under the profile form.                                                                           |
| `TemplatesPanel.tsx`  | Day formats: create, edit, reorder blocks, use today, duplicate, delete (with Undo).                                                                   |

## `src/test/`

| File                                       | What it tests                                                                                                                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup.ts`                                 | Adds jest-dom matchers and cleans up after each test.                                                                                                                                                     |
| `auth-pages.test.tsx`                      | Sign-up and login forms: validation, server errors, redirects.                                                                                                                                            |
| `today.test.tsx`                           | Today with a fake API: your day formats, ticking, adding by typing, delete with Undo.                                                                                                                     |
| `personal.test.tsx`                        | Your menu, category pages, day formats and \"about\", including accounts saved before they existed.                                                                                                       |
| `util.tsx`                                 | Step 5. Shared test helpers: a signed-in test user, `server()` (fake API that records calls), `renderAt()`, `sent()`.                                                                                     |
| `social.test.tsx`                          | Step 5. Friends list, requests, search and add, profiles (stranger, friend, not found), groups (create, owner vs member controls, invite link).                                                           |
| `community.test.tsx`                       | Step 6. Leaderboard rows (medals, change, 7-day line, "not ranked yet"), switching board and period, the pinned "you" row, the "confirm your email" note and invite link, feed reactions, and the bell.   |
| `step7.test.tsx`                           | Step 7. Landing page headings and links, the phone "More" menu, and no confetti with reduced motion. (The task Undo test is in `tracking.test.tsx`; the "Invite friends" setup step in `step4.test.tsx`.) |
| `design.test.tsx`                          | The lock on Today, locking in without a plan, earned locks, opening before the session is renewed, a plan that didn't load, and the front page demo.                                                      |
| `focus-session.test.ts, plan-text.test.ts` | The timer's arithmetic; reading a typed plan.                                                                                                                                                             |
| `server-wake.test.tsx, csp.test.ts`        | The "waking up" note; the page's security rule matches its script.                                                                                                                                        |
| `sharing.test.tsx`                         | Show password, reports, country boards, who can see your progress.                                                                                                                                        |
| `step4.test.tsx`                           | Onboarding, main goal bar, Day & goal settings, privacy switches, old-tracker import preview, change password, delete account, Nutrition, Health tabs, daily numbers on Today.                            |
| `tracking.test.tsx`                        | Tasks (add, done, budget), tasks on Today, Week, Month and Progress.                                                                                                                                      |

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
