# API reference: how it works

Lock-in's API has **123 endpoints**, all under `/api/v1`. You don't need to read code to see them: the
server publishes a complete, interactive reference.

## Where to see it

With `npm run dev` running:

- **<http://localhost:4000/api/docs>**: Swagger UI. Every endpoint grouped by feature (auth, days, tasks,
  friends, groups, leaderboards…), with what it does, what it expects, what it returns and which errors
  it can give.
- **<http://localhost:4000/api/openapi.json>**: the same thing as an OpenAPI 3.1 file. Tools like Postman
  or Insomnia can import it.

These are on in development and **off in production** unless `API_DOCS=true` (see the security review, F10).

### Trying a signed-in endpoint

1. Open `POST /auth/login` → **Try it out**, enter your email and password, **Execute**.
2. Copy `accessToken` from the response.
3. Click **Authorize** (top right), paste the token, **Authorize**.
4. Every endpoint with a lock icon now runs as you. The token lasts 15 minutes; log in again after that.

## How the reference is built (so it can never fall behind)

Nothing is written by hand twice. The reference is generated from the code that actually runs:

```
routes.ts ──► every router and its URL prefix (the app mounts exactly this list)
   │
   ├─ walk each router's routes ──► method + path (":id" becomes "{id}")
   │                                 + does it need sign-in? (requireAuth on the router or route)
   │
   ├─ validate({ body, query, params }) ──► the zod schemas, remembered in routeSchemas
   │                                         ──► z.toJSONSchema() ──► request body + parameters
   │
   └─ openapi/descriptions.ts ──► summary, description, success code and extra errors per endpoint
                                   (keyed "POST /groups/{id}/leave")
```

1. **`src/routes.ts`** lists every router (`MOUNTS`). `app.ts` mounts the routers from this list and
   `openapi/document.ts` reads the same list, so a route can't exist without being documented.
2. **`src/middleware/validate.ts`** keeps the schemas of each `validate(...)` call in a `WeakMap`
   (`routeSchemas`). The documentation reads them from there, so the documented input is always exactly
   what the server checks.
3. **`src/openapi/descriptions.ts`** holds the human words: a short summary, what it returns, its success
   code (200/201/204) and any extra error codes (404, 409, 423…). 400 (bad input) and 401 (not signed in)
   are added automatically where they apply.
4. **`src/openapi/document.ts`** puts it together into the OpenAPI document.

## The safety net: `test/openapi.test.ts`

- Every route in the app has a description, and no description points at a route that no longer exists.
  Add an endpoint without describing it → the test fails and says which one.
- The list of endpoints that work **without** signing in is pinned exactly (health, sign-up, login,
  refresh, logout, verify, resend, forgot, reset, username check, and the secret-protected cron URL).
  Accidentally making a private endpoint public fails the test.
- Spot checks that schemas really reach the docs, and that `/api/openapi.json` has all 123 operations.

## Adding an endpoint (checklist)

1. Write the route in the feature's router with `validate({ ... })` for its input.
2. If it's a new router, add it to `MOUNTS` in `src/routes.ts`.
3. Add a line to `ROUTE_DOCS` in `src/openapi/descriptions.ts`.
4. `npm -w apps/api test`: the OpenAPI test tells you if anything is missing.

## Errors (same shape everywhere)

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Some fields need attention",
  "fields": { "email": "Invalid email" }
}
```

| Status | `code`             | Meaning                                                       |
| ------ | ------------------ | ------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR` | Input failed the checks; `fields` says which                  |
| 401    | `UNAUTHORIZED`     | No valid access token (or it was revoked): refresh or sign in |
| 403    | `FORBIDDEN`        | Signed in, but not allowed (e.g. not the group owner)         |
| 404    | `NOT_FOUND`        | Doesn't exist, **or** exists but isn't yours to see           |
| 409    | `CONFLICT`         | Already taken (email, username, name) or changed meanwhile    |
| 423    | `ACCOUNT_LOCKED`   | Too many wrong passwords; wait 15 min or reset                |
| 429    | `RATE_LIMITED`     | Too many requests from your connection; wait a little         |
