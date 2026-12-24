# Code and security review (17 Dec 2026)

This is a full review of the Lock-in code done after the website was finished (steps 1–7) and before the
deployment phase. It lists what was checked, what was wrong, how each problem was fixed, and which risks
were accepted on purpose. Every fix has an automated test so it can't quietly come back.

**Result:** 12 problems found and all fixed. 11 were fixed on 17 Dec; the 12th (security headers for the
hosted website) is hosting config, so it was done in the deployment phase on 22 Dec. 9 smaller risks are accepted and explained.
Dependencies are upgraded and `npm audit` shows only 1 low, development-only item.

## What was reviewed

| Area                | What was checked                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Login               | Password hashing, same error and timing for unknown emails, lockout after failed attempts, rate limits                 |
| Sessions and tokens | Access token (JWT) settings, refresh-token rotation and theft detection, cookie flags, sign-out, password change/reset |
| Email links         | Verify and reset links: random, stored hashed, single use, expiry, "only the newest works", mail-bombing               |
| Privacy and access  | Every query on your data includes your user id; friends, profiles, shared day plans, groups, feed, leaderboards        |
| Legacy import       | Body size, caps on every list, zod schemas, dry run, merge and replace                                                 |
| Input validation    | zod on every body, query and URL parameter; operator injection (`$gt`); query-string objects; mass assignment          |
| Rate limits         | Which routes have them and whether the IP is read correctly behind a proxy                                             |
| Configuration       | Secrets length, production-only rules, what the API reveals (docs page, error messages, stack traces)                  |
| Dependencies        | `npm audit` and outdated packages                                                                                      |

## Findings and fixes

Severity: **High** = could expose private data or take over an account; **Medium** = abuse or a real but
limited leak; **Low** = hardening.

| #   | Severity | Area            | Problem                                                                                                                                                                                                                          | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Test                                                                                     |
| --- | -------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| F1  | Medium   | Login           | The failed-login counter was read, increased in code, then written back. Many wrong guesses sent at the same moment all read the same number, so the lock never triggered.                                                       | The counter is increased inside the database (`$inc`), which is atomic; the new value decides the lock. `modules/auth/service.ts` `login()`.                                                                                                                                                                                                                                                                                                                        | `auth.test.ts` "parallel wrong guesses still lock the account"                           |
| F2  | Medium   | Rate limits     | Change password, delete account and the legacy import check a password or do heavy work but had no rate limit, so a stolen access token could guess the password freely.                                                         | They share the strict per-IP limit with login (`AUTH_RATE_LIMIT_*`). `app.ts`.                                                                                                                                                                                                                                                                                                                                                                                      | `app.test.ts` "rate limits everything under /api/v1, and password routes more strictly"  |
| F3  | Medium   | Email links     | Forgot password and resend verification sent the email before answering, so a real account answered slower (sending mail takes time): timing revealed who has an account. Anyone could also flood someone's inbox.               | The email work now runs after the answer is sent (`afterResponse()`), and an account gets at most one link of each kind per minute (`LINK_COOLDOWN_MS`). `modules/auth/service.ts`.                                                                                                                                                                                                                                                                                 | `auth.test.ts` "sends at most one link of a kind per minute"                             |
| F4  | High     | Privacy (feed)  | The friends feed showed "X joined group Y" for every group a friend joined, including groups you're not in, so group names leaked. You could also react to those events.                                                         | "Joined a group" events are shown only for groups you are a member of, in the feed and in `canSee()` (reactions). `modules/activity/feedRouter.ts`.                                                                                                                                                                                                                                                                                                                 | `community.test.ts` "a friend's feed never shows joins of groups you are not in"         |
| F5  | Medium   | Privacy (day)   | A shared day plan returned the day score even when its owner had turned off "show day score".                                                                                                                                    | The score is `null` unless it's your own day or the owner shows it. `modules/social/usersRouter.ts`.                                                                                                                                                                                                                                                                                                                                                                | `social.test.ts` "day plan is shared only with friends…"                                 |
| F6  | Medium   | Groups          | After the owner removed someone, that person could rejoin at once with the invite link they already had.                                                                                                                         | Removing a member also replaces the invite code. `modules/social/groupsRouter.ts`.                                                                                                                                                                                                                                                                                                                                                                                  | `social.test.ts` "only the owner can rename, rotate the code, remove members or delete"  |
| F7  | Low      | Groups          | Leaving a group read the member list, changed it in code and wrote it back. Two people leaving at the same moment could undo each other (one "came back").                                                                       | The write only happens if the member list is still exactly what was read; otherwise it reads again (up to 5 times). `removeFromGroup()`.                                                                                                                                                                                                                                                                                                                            | `social.test.ts` "people leaving at the same moment never undo each other"               |
| F8  | Medium   | Rate limits     | Only the sign-in routes had a limit; the rest of the API had none, so one client could flood it.                                                                                                                                 | A general per-IP limit on all of `/api/v1`: 300 requests a minute by default (`API_RATE_LIMIT_*`). `middleware/rateLimit.ts`, `app.ts`.                                                                                                                                                                                                                                                                                                                             | same as F2                                                                               |
| F9  | Low      | Configuration   | `CRON_SECRET` (guards the "run the hourly job" URL) could be any length, even one character.                                                                                                                                     | Must be empty (URL off) or at least 32 characters, or the API refuses to start. `config/env.ts`.                                                                                                                                                                                                                                                                                                                                                                    | `app.test.ts` "API docs can be switched off…"                                            |
| F10 | Low      | Configuration   | The API docs page (`/api/docs`, with its relaxed content-security policy) was always on, also in production, mapping every route for anyone.                                                                                     | New `API_DOCS` setting: on in development, off in production unless set to `true`. `config/env.ts`, `app.ts`.                                                                                                                                                                                                                                                                                                                                                       | `app.test.ts` "API docs can be switched off…"                                            |
| F11 | High     | Sessions        | After a password change, a password reset or deleting the account, access tokens already handed out kept working for up to 15 minutes. A deleted account's token could even keep writing data that no longer belonged to anyone. | Each user has `tokensValidAfter`. Password change and reset set it to now; `requireAuth` refuses tokens issued before it, and refuses tokens of accounts that no longer exist. To avoid a database read on every request, the answer is remembered for 30 seconds per user (forgotten at once on this server when it changes). The website already refreshes quietly after a 401, so your own device carries on. `middleware/auth.ts`.                              | `account.test.ts` "access tokens handed out before the change stop working"; delete test |
| F12 | Low      | Website hosting | `apps/web/vercel.json` has good headers but no Content-Security-Policy, and `sw.js` should never be cached by the CDN (or an app update can be stuck).                                                                           | **Done in the deployment phase (22 Dec):** `apps/web/vercel.json` now sends this CSP: `default-src 'self'; script-src 'self' 'sha256-<hash of the inline theme script>'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; manifest-src 'self'; worker-src 'self'` (plus `base-uri`, `form-action` and `object-src` limits), and `Cache-Control: no-cache` on `/sw.js` and `/index.html`. | `apps/web/src/test/csp.test.ts`                                                          |

### Dependencies

`npm audit` before the review reported critical and high issues in packages the API uses (mostly through
older `mongoose` / `mongodb` and `nodemailer`). Upgraded:

| Package (apps/api)            | Before | After  | Notes                                                                                      |
| ----------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------ |
| `mongoose`                    | 8.19   | 9.13.6 | `new: true` option renamed to `returnDocument: 'after'` everywhere; filter typing stricter |
| `nodemailer`                  | 7.0    | 10.6.7 | Same `createTransport` / `sendMail` API                                                    |
| `mongodb-memory-server` (dev) | 10.2   | 12.x   | Downloads MongoDB 8 the first time on your PC for `MONGODB_URI=memory`                     |

What's left: 1 **low** item in `esbuild` (used by Vite's dev server only, never in production).

## Checked and found OK

- **Your data is yours:** every query on a user's data includes `userId` (all routers checked, including
  the multi-line ones). Tests in every suite try user B reading/editing user A's rows and get 404.
- **Passwords:** bcrypt cost 12; unknown emails spend the same time (`burnPasswordCheck`) and get the same error.
- **Access token:** HS256 only (algorithm pinned, so a forged "none" token fails), issuer and audience
  checked, 15 minutes, secret must be ≥ 32 characters.
- **Refresh token:** random, stored only as a SHA-256 hash, rotated on every use with an atomic claim;
  reusing an old one signs out that whole login (theft detection). Since 24 Dec, an old one still works for a
  minute while its replacement is unused, because closing the page mid-refresh used to sign people out. Signing
  out ends the whole login at once. Cookie is `httpOnly`, `sameSite=lax`,
  limited to `/api/v1/auth`, and `Secure` is required in production.
- **CSRF:** the cookie only works on `/api/v1/auth`, `sameSite=lax` stops other sites posting with it, and
  every other route needs the `Authorization` header, which other sites can't set.
- **Email codes** (since 24 Dec; before that, links): 6 random digits, stored only as an HMAC keyed with the
  server secret, 5 guesses per code (counted atomically), single use, expire (48 h verify, 30 min reset), only
  the newest works, one new code per minute, per-IP rate limit. Emails contain no links at all (see below). Names in emails are HTML-escaped.
- **Groups:** owner-only actions go through `loadAsOwner`; joining is atomic and respects the 50-member cap.
- **Leaderboards:** only confirmed emails; global board only public profiles; group boards recheck
  membership even when the result comes from the cache; blocked people hidden.
- **Legacy import:** 8 MB limit only on `/api/v1/import` (200 kB everywhere else); every list is capped;
  checked by zod schemas; dry run saves nothing.
- **Input:** zod on every route. zod objects drop any field they don't list, so extra fields like `userId`
  or `role` never reach the database (no mass assignment); `$`/dotted keys stripped; query strings can't become objects; search text is
  regex-escaped.
- **Errors:** unknown errors become a plain 500 without stack traces; duplicate keys become 409.
- **Headers:** helmet on the API; CORS only for `APP_ORIGIN`.

## Accepted risks (not changed, on purpose)

| Risk                                                                   | Why it's accepted / what limits it                                                                       |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Sign-up says "an account with this email already exists"               | Needed for a clear sign-up form; the route is rate-limited. Usernames are public anyway.                 |
| Someone can lock your account by guessing wrong 5 times                | It's per-IP rate-limited, lasts 15 minutes, and "reset password" unlocks at once.                        |
| A profile picture URL (`avatarUrl`) loads from another site            | That site could see who looked at the picture. Uploading pictures to our own storage is a later feature. |
| The global leaderboard is computed from all public users on request    | Cached and fine for the expected size; precompute in a job if it grows.                                  |
| Blocked people still see each other inside a group they both belong to | Group boards are shared by design; leaving the group or the owner removing someone ends it.              |
| The Consistency Score shows on boards even with "show day score" off   | CS is the leaderboard number itself; turn off leaderboards / make the profile private to hide it.        |
| User search uses a text match that scans                               | Fine at current size, rate-limited; add a text index later if needed.                                    |
| `TRUST_PROXY` must be set right when deployed                          | Otherwise rate limits see the proxy's IP. It's in the deployment checklist.                              |
| Changes made offline are lost if the tab is closed before reconnecting | The banner tells you you're offline; a full offline queue is a later feature.                            |

## How to re-check

```bash
npm audit                     # dependency advisories
npm test                      # 72 shared + 110 API + 46 web tests, including every fix above
npm run lint && npm run typecheck
```

## Follow-up (24 Dec 2026): codes instead of email links

**Problem.** On the live site the reset email's button didn't open for Piyush. Brevo (the email provider)
rewrites every link through its click-tracking domain, which some networks, DNS filters and ad blockers block.
It also meant the one-time secret in the link passed through the tracker. Brevo only lets Enterprise accounts
turn click tracking off.

**Fix.** Verify and reset emails now carry a **6-digit code** and no links at all; the page address is shown as
plain text. The code is typed on `/verify-email` or `/reset-password` with the email address.

| Risk                      | How it's handled                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guessing (1 in 1,000,000) | 5 guesses per code, counted atomically before comparing; then the code dies. New code at most once a minute; per-IP limit of 20 requests / 15 min on these routes. |
| Database leak             | Only `HMAC-SHA256(server secret, userId:type:code)` is stored, so a leaked row can't be reversed without the secret.                                               |
| Telling accounts apart    | Unknown email, wrong code and expired code all give the same 400 answer.                                                                                           |
| Code in the subject line  | Shown so it's visible in the inbox list (common practice); it is useless without the email address and expires.                                                    |

Tests: `auth.test.ts` (5-guess limit, spaces allowed, keyed hash, no `<a` in the email),
`auth-pages.test.tsx` (forgot → code → new password; confirm email by code).
