# Lock-in documentation

This folder is the full record of how Lock-in is built: what each part does, why it was done that way,
and what happened at every step of the build. It is written so you can learn the project from zero.

## Where to start

Read these in order the first time:

1. **[architecture.md](architecture.md)**: the big picture. What runs where, how a click in the browser
   turns into a saved row in the database, how sign-in works, and how scores are calculated.
2. **[scoring.md](scoring.md)**: the scoring rules in plain words, with worked examples. These are the
   rules from your original tracker, ported exactly.
3. **[build-log.md](build-log.md)**: a diary of the build, step by step and checkpoint by checkpoint.
   It says what was built, why, which decisions were made, what changed from the plan, and which
   problems came up and how they were fixed.
4. **[walkthrough/](walkthrough/)**: every file in the repository, one short explanation each.
   - [walkthrough/root.md](walkthrough/root.md): the files at the top of the repo (configs, CI, tooling)
   - [walkthrough/shared.md](walkthrough/shared.md): `packages/shared` (rules and types used by both sides)
   - [walkthrough/api.md](walkthrough/api.md): `apps/api` (the server)
   - [walkthrough/web.md](walkthrough/web.md): `apps/web` (the website)
5. **[glossary.md](glossary.md)**: short definitions of every technical word used in these docs
   (JWT, Mongoose, zod, optimistic update, and so on).

Other documents:

- [deployment.md](deployment.md): how Lock-in goes live (Vercel, Render, Atlas, Brevo) and the CI/CD
  pipeline (GitHub Actions checks, Vercel and Render deploy main after the checks pass, Jenkins checks and smoke-tests), step by step.
- [api.md](api.md): the API reference (all 123 endpoints at `/api/docs`), how it is generated from the
  code, and how to try signed-in endpoints.
- [security-review.md](security-review.md): the code and security review of 17 Dec 2026: what was
  checked, every problem found and how it was fixed, and the risks accepted on purpose.

- [PLAN.md](PLAN.md): the plan you approved before any code was written (schemas, endpoints, deployment).
- The root [README.md](../README.md): how to run the project and the list of API endpoints.

## How these docs are kept up to date

Every build step adds a section to `build-log.md`, and every new file gets a line in the walkthrough.
If something in the code changes how a part works, the matching doc is updated in the same checkpoint.
