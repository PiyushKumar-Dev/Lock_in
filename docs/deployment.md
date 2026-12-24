# Deployment and CI/CD

This is how Lock-in goes live and how every change gets checked and shipped. Read it top to bottom the
first time; later, each section works on its own.

## Live addresses

| What    | Address                                      |
| ------- | -------------------------------------------- |
| Website | <https://lock-in-88ua.vercel.app>            |
| API     | <https://lock-in-api.onrender.com>           |
| Health  | <https://lock-in-api.onrender.com/health>    |
| Code    | <https://github.com/PiyushKumar-Dev/Lock_in> |

## The big picture

```
 you: git push ──► GitHub (public repo PiyushKumar-Dev/Lock_in)
                     │
                     ├──► GitHub Actions "CI": format, lint, typecheck, tests, build, audit, secret scan
                     │      (runs on every push and pull request; a red ✗ on GitHub means something broke)
                     │
                     ├──► GitHub Actions "Hourly job": every hour calls the API's tick URL
                     │
                     ├──► Vercel (main only): builds the website, publishes it once the CI checks pass
                     ├──► Render (main only): waits for the CI checks to pass, then builds the API
                     │
                     └──► Jenkins (on your PC) notices the new commit, runs the same checks, then on main
                              smoke-tests the live site once Render and Vercel have put it live.
                              (It can also deploy by hand: Build with Parameters → DEPLOY.)

 browser ──► https://lock-in-88ua.vercel.app ──(/api/* rewrite)──► https://lock-in-api.onrender.com
                                                                   │
                                                                   ├──► MongoDB Atlas (database)
                                                                   └──► Brevo (emails)
```

| Piece              | Where it runs                  | Cost                  | Why this choice                                                                                  |
| ------------------ | ------------------------------ | --------------------- | ------------------------------------------------------------------------------------------------ |
| Website            | **Vercel**                     | Free (Hobby)          | Made for Vite/React sites: global CDN, HTTPS, and the `/api` rewrite keeps cookies first-party.  |
| API                | **Render** web service         | Free                  | Runs a normal Node server from the repo with a health check; `render.yaml` describes it as code. |
| Database           | **MongoDB Atlas** M0           | Free (512 MB)         | Managed MongoDB with backups-on-upgrade, from the people who make MongoDB.                       |
| Email              | **Brevo** SMTP                 | Free (300 emails/day) | Plain SMTP, so the code doesn't depend on one provider.                                          |
| Hourly job         | **GitHub Actions** schedule    | Free for public repos | Render's free plan sleeps after ~15 min idle, so a timer inside the API can't be trusted.        |
| Checks on GitHub   | **GitHub Actions** CI          | Free for public repos | Every push and pull request is checked on GitHub itself, even when your PC is off.               |
| Deploys            | **Vercel + Render** Git deploy | Free                  | They deploy `main` themselves after CI passes, so deploys work even when your PC is off.         |
| CI/CD pipeline     | **Jenkins** in Docker, your PC | Free                  | What you asked for: the full pipeline under your control, smoke test, and manual redeploys.      |
| Dependency updates | **Dependabot**                 | Free                  | Opens weekly pull requests for package updates; CI checks each one.                              |

**Who deploys? (changed 24 Dec 2026)** Vercel and Render deploy `main` straight from GitHub, and both wait
for the GitHub Actions checks first: Render with `autoDeployTrigger: checksPass`, Vercel with **Deployment
Checks** (section 4). So a push goes live even when your PC is off, and a red commit never goes live. Jenkins
runs the same checks plus a smoke test of the live site, and **does not deploy by default**, so one commit is
never deployed twice. If you ever need to push a build out by hand, open the `main` job in Jenkins →
**Build with Parameters** → tick **DEPLOY**.

**The website and API go live a few minutes apart.** Vercel finishes in about 1–2 minutes, Render in about
3–5 minutes after CI. For most changes that doesn't matter. When a change needs both at once (like the
24 Dec email codes, where the new pages send a code the old API doesn't understand), expect a few minutes
where that one feature fails; everything else keeps working.

**Other tools worth knowing** (not needed now): **SonarCloud** (free code-quality scans for public repos),
**Sentry** (error tracking for the website and API, free tier), **UptimeRobot** or **Better Stack**
(pings `/health` and emails you if the site goes down), **Docker images** for the API (if you move off
Render), and **GitHub Actions instead of Jenkins** (it can deploy too; Vercel's docs show the exact steps).

---

## 1. Database: MongoDB Atlas

1. Sign up at <https://www.mongodb.com/cloud/atlas>, create a **free M0** cluster (region: Mumbai or
   Singapore, close to Render's Singapore region).
2. **Database Access** → add a database user with a long generated password (role: read and write to any
   database).
3. **Network Access** → add `0.0.0.0/0` (Render's free plan has no fixed IP; the user/password still protects it).
4. **Connect → Drivers** → copy the connection string and put the database name in it:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/lockin?retryWrites=true&w=majority`.
   This is your `MONGODB_URI`. Keep it secret; never commit it.

## 2. Email: Brevo

Render's free plan **blocks the email ports** (25, 465, 587), so the API sends mail through Brevo's
**HTTPS API** instead of SMTP (`BREVO_API_KEY`; `apps/api/src/lib/mailer.ts`).

1. Sign up at <https://www.brevo.com>. **Senders, domains & dedicated IPs → Senders** → add and verify the
   email you'll send from (Brevo emails you a confirmation link).
2. **SMTP & API → API Keys → Generate a new API key**. Copy it: this is `BREVO_API_KEY` (shown only once).

## 3. API: Render

1. Sign in to <https://render.com> with GitHub and allow access to the `Lock_in` repo.
2. **New → Blueprint** → pick `Lock_in`. Render reads `render.yaml` and creates `lock-in-api`.
3. It asks for the values marked `sync: false`:
   - `MONGODB_URI`: from step 1.
   - `APP_ORIGIN`: your Vercel address: `https://lock-in-88ua.vercel.app` (no trailing slash).
   - `BREVO_API_KEY`: from step 2. `MAIL_FROM`: e.g. `Lock-in <you@example.com>` (the verified sender).
4. `JWT_ACCESS_SECRET` and `CRON_SECRET` are generated by Render (random, 44 characters).
5. After the first deploy, open `https://lock-in-api.onrender.com/health`: you should see `"ok":true`.
6. **Settings → Build & Deploy → Auto-Deploy**: choose **After CI Checks Pass**. (`render.yaml` says the same,
   but a service created before 24 Dec keeps its old setting until you change it here or sync the Blueprint.)
7. **Settings → Deploy Hook**: copy the URL. Only Jenkins' manual DEPLOY uses it (it's a secret: anyone with
   it can deploy).

`render.yaml` explained: `autoDeployTrigger: checksPass` (each push to main deploys once GitHub's checks pass), `npm ci --include=dev` (the
TypeScript build tools are dev packages), `healthCheckPath: /health` (Render only switches to a new version
once it answers), `TRUST_PROXY=2` (Vercel's proxy + Render's proxy, so rate limits see the real visitor IP),
`CRON_ENABLED=false` (the hourly job comes from GitHub Actions).

## 4. Website: Vercel

1. Sign in to <https://vercel.com> with GitHub → **Add New → Project** → import `Lock_in`.
2. **Root Directory: `apps/web`**. Framework: Vite. Leave build settings as they are; `apps/web/vercel.json`
   sets them (install and build from the repo root, because the site uses the shared package).
3. **Environment Variables**: `VITE_SITE_URL` = your Vercel address (used in the share-preview tags).
4. Deploy once from the dashboard. Note the address (that's the "Vercel link").
5. `apps/web/vercel.json` sends `/api/*` to `https://lock-in-api.onrender.com` (filled in on 22 Dec).
6. **Settings → Git**: check the project is connected to `PiyushKumar-Dev/Lock_in` and the Production Branch
   is `main`. From now on every push to `main` deploys the site by itself (other branches don't deploy).
7. **Settings → Deployment Checks → Add Checks → GitHub Actions**: pick the CI jobs ("Lint, typecheck, test,
   build" and the secret scan). Vercel then builds every push but only switches the live site over once
   those checks are green.
8. Use only one Vercel project for this repo. A second project on the same repo (for example an old
   `lock_in` one) would build every push too; delete it in its **Settings → Advanced → Delete Project**.

`vercel.json` explained:

- `git.deploymentEnabled: { "*": false, "main": true }`: only pushes to `main` deploy. Other branches (for
  example Dependabot's update branches) don't make preview deployments.
- `rewrites`: `/api/*` goes to Render, so the browser only ever talks to your Vercel address (cookies work,
  no CORS); every other path serves `index.html` (the React app handles the URL).
- `headers`: a strict **Content-Security-Policy** (only your own scripts run; the one inline script, which
  sets dark mode before the page draws, is allowed by its SHA-256 hash), HSTS, no framing, no sniffing.
  `sw.js` and `index.html` are never cached, so a new version reaches people straight away; built files
  under `/assets/` are cached for a year (their names change on every build).
- The test `apps/web/src/test/csp.test.ts` fails if someone edits the inline script without updating the
  hash, and prints what the hash should be.

## 5. GitHub settings and secrets

In the repo on GitHub → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret               | Value                                                           | Used by    |
| -------------------- | --------------------------------------------------------------- | ---------- |
| `LOCKIN_API_URL`     | `https://lock-in-api.onrender.com` (no trailing slash)          | Hourly job |
| `LOCKIN_CRON_SECRET` | the `CRON_SECRET` value from Render → lock-in-api → Environment | Hourly job |

Until both are set the hourly workflow skips itself (green, with a note). Test it with **Actions → Hourly
job → Run workflow**.

Recommended: **Settings → Branches → Add rule** for `main`: require the "Lint, typecheck, test, build"
check to pass before merging a pull request.

## 6. Jenkins (on your PC)

You need **Docker Desktop** for Windows (<https://www.docker.com/products/docker-desktop/>).

1. Start Jenkins (from `D:\Desktop\Personal_Tracker`):
   ```
   docker compose -f jenkins/docker-compose.yml up -d --build
   ```
   The image is Jenkins LTS + Node 22 + the plugins in `jenkins/plugins.txt`.
2. Open <http://localhost:8080>. Get the first password with
   `docker exec lockin-jenkins cat /var/jenkins_home/secrets/initialAdminPassword`, then create your admin user
   (choose **"Select plugins to install" → None**: they're already in the image).
3. **Manage Jenkins → Credentials → System → Global → Add Credentials**, kind **Secret text**, one per row:

   | ID                   | Secret                                                                                      |
   | -------------------- | ------------------------------------------------------------------------------------------- |
   | `render-deploy-hook` | Render deploy hook URL (step 3.7)                                                           |
   | `vercel-token`       | Vercel → Account Settings → Tokens → Create                                                 |
   | `vercel-org-id`      | run `npx vercel link` in `apps/web` once; copy `orgId` from `apps/web/.vercel/project.json` |
   | `vercel-project-id`  | `projectId` from the same file (the `.vercel` folder is git-ignored)                        |
   | `lockin-site-url`    | `https://lock-in-88ua.vercel.app`                                                           |
   | `lockin-api-url`     | `https://lock-in-api.onrender.com`                                                          |

4. **New Item → Multibranch Pipeline**, name `lock-in`:
   - Branch Sources → **GitHub** → Repository HTTPS URL `https://github.com/PiyushKumar-Dev/Lock_in`
     (public, so no credentials needed to read it).
   - Build Configuration: **by Jenkinsfile**, path `Jenkinsfile`.
   - Scan Multibranch Pipeline Triggers: **Periodically**, every **5 minutes** (your PC isn't reachable from
     the internet, so GitHub can't call Jenkins; Jenkins checks GitHub instead).
   - Save. Jenkins scans the repo and starts a build for `main`.

### What the Jenkinsfile does

| Stage                   | What happens                                                                                     | Branches |
| ----------------------- | ------------------------------------------------------------------------------------------------ | -------- |
| Tools                   | Prints the Node and npm versions (useful when something breaks).                                 | all      |
| Install                 | `npm ci`: installs exactly what `package-lock.json` says.                                        | all      |
| Build shared package    | Compiles `packages/shared`, which the other checks read.                                         | all      |
| Checks (in parallel)    | Prettier format check, ESLint, TypeScript typecheck.                                             | all      |
| Test                    | All unit and API tests (the API tests start a throwaway MongoDB inside the container).           | all      |
| Build                   | Production builds of the API and website.                                                        | all      |
| Dependency audit        | `npm audit --omit=dev --audit-level=high`: stops on high or critical advisories in shipped code. | all      |
| Deploy API (Render)     | Only with **DEPLOY** ticked: calls the deploy hook; Render builds the API from the same commit.  | main     |
| Deploy website (Vercel) | Only with **DEPLOY** ticked: `vercel pull`, `vercel build --prod`, `vercel deploy --prebuilt`.   | main     |
| Smoke test              | Waits (up to 20 min) until `/health` reports this commit, then checks the site and `/api`.       | main     |

If any stage fails, everything after it is skipped. Open the red stage to read the error. The four Render and
Vercel credentials are only needed for the manual DEPLOY; the two address credentials are needed for the
smoke test.

## 7. First launch checklist

1. Steps 1–5 above; the API shows `"ok":true` on `/health`.
2. Sign up on the live site with your real email; the verification email arrives (check spam the first time).
3. Make a second account in a private window; add each other as friends; check the leaderboard.
4. Run the hourly workflow by hand once; it answers with a summary.
5. Push a small change; watch CI go green, then Vercel and Render deploy it, then Jenkins' smoke test pass.

## When something goes wrong

| Symptom                                    | Likely cause and fix                                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Site loads, but every action fails         | The API is asleep or failing (open `https://lock-in-api.onrender.com/health`), or the Render URL in `vercel.json` is wrong. |
| Sign-in works, then logs out on reload     | `APP_ORIGIN` on Render doesn't exactly match the site address, or `COOKIE_SECURE` isn't `true`.                             |
| First request after a while takes ~1 min   | Render free plan waking up. Normal; a paid plan ($7/month) stays awake.                                                     |
| API won't start on Render                  | Render → Logs. Usually a missing or wrong environment variable (the API names it).                                          |
| Emails don't arrive                        | Sender not verified in Brevo, or wrong `SMTP_USER` / `SMTP_PASS`. Render logs show "email send failed".                     |
| Jenkins: `npm ci` fails "lock out of sync" | Run `npm install` locally and commit the updated `package-lock.json`.                                                       |
| Jenkins: CSP test fails                    | The inline script in `apps/web/index.html` changed. Copy the hash from the test output into `vercel.json`.                  |
| Everyone shares one rate limit             | `TRUST_PROXY` is wrong for the setup; it's 2 with Vercel in front of Render.                                                |
