# Invoice API

REST API for a personal invoice generator: invoices with line items, saved clients, and a profile (your details and bank account) that fills every new invoice. Single owner, no public sign-up.

**Stack:** Fastify 5 · TypeScript (ESM) · Prisma 7 on PostgreSQL · zod v4 via `fastify-type-provider-zod` · JWT access token + single-use refresh cookie

---

## Quick start

Requires Node 22+ and a PostgreSQL database.

```bash
npm install
cp .env.example .env          # then edit it (see Environment)
npx prisma generate
npx prisma migrate dev        # creates the tables
npm run db:seed               # creates your login and an empty profile
npm run dev                   # http://localhost:3000
```

- Check it is alive: `GET /health`
- List every endpoint: `GET /api`

The Prisma client is generated into `src/generated/` (git-ignored, never edited). Run `npx prisma generate` again after any schema change.

## Environment

Validated at boot by `src/plugins/env.ts`. The server exits with a list of problems if anything is invalid.

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | | PostgreSQL connection string |
| `ACCESS_SECRET` | yes | | Signs access tokens. At least 32 random characters |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | seed only | | Your login. Password at least 12 characters |
| `ADMIN_NAME` | no | `Owner` | Pre-fills your profile name and account holder |
| `ACCESS_EXPIRES_IN` | no | `15m` | |
| `REFRESH_EXPIRES_IN` | no | `7d` | |
| `NODE_ENV` | no | `development` | `production` makes cookies `Secure` and locks `GET /api` behind sign-in |
| `PORT` / `HOST` | no | `3000` / `0.0.0.0` | |
| `CORS_ORIGIN` | no | `*` | Comma-separated exact origins. `*` works outside production only |
| `TRUST_PROXY` | no | `false` | Set `true` behind a proxy or load balancer, or every client shares one rate-limit bucket |
| `INVOICE_PREFIX` | no | `INV` | Invoice numbers look like `INV-2026-001` |
| `TIMEZONE` | no | `Africa/Lagos` | Decides which year a new invoice number uses |
| `RATE_LIMIT_MAX` | no | `100` | Requests per window, per IP |
| `RATE_LIMIT_WINDOW_MS` | no | `900000` | 15 minutes |

Example `.env`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/invoices
ACCESS_SECRET=replace-with-48-random-characters-from-the-command-below
ADMIN_NAME="Your Name"
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD=a-long-password-12+
CORS_ORIGIN=*
```

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

The seed never changes an existing account, so editing `ADMIN_PASSWORD` later does nothing. To set a new password, run `RESET_PASSWORD=true npm run db:seed` once. This also signs out every session.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Compile, then watch TypeScript and restart on changes |
| `npm run build:ts` | Compile to `dist/` |
| `npm start` | Build and run `dist/app.js` (production) |
| `npm test` | Run the unit tests |
| `npm run db:migrate` | `prisma migrate dev` (development) |
| `npm run db:deploy` | `prisma migrate deploy` (production) |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:seed` | Create the owner account and profile |

## Project layout

```
prisma/
  schema/            schema.prisma (generator, Currency enum), identity.prisma (Users, Session),
                     billing.prisma (Profile, Clients, Invoices, InvoiceItems)
  migrations/
  seed.ts            creates the owner account and profile
prisma.config.ts     Prisma CLI config (schema folder, migrations, seed)
src/
  app.ts             entry: autoloads plugins, then guards, then routes
  routes.ts          registers every route by hand
  plugins/           env, prisma, cors, cookie, rate-limit, error-handler, sensible, zod   (autoloaded)
  guards/            requireAuth                                                           (autoloaded)
  lib/               JWT, password, session, cookies, response + error helpers,
                     invoice / client / profile logic, api-docs
  routes/            auth, profile, clients, invoices, meta   (one endpoint per file)
  generated/         Prisma client output (do not edit)
test/
```

`src/plugins` and `src/guards` are autoloaded. Routes are not: each one is imported and registered by hand in `src/routes.ts`. **A route file that is not registered there does not exist.**

## Data model

- **Users / Session**: the owner account and hashed refresh tokens.
- **Profile**: your details, bank account, default notes, currency and `dueDays`. One row, created empty on first read. Copied onto every new invoice.
- **Clients**: saved clients to pick from. Names are unique ignoring case.
- **Invoices**: number (unique), issue and due dates, currency (`NGN` or `USD`), project, deposit, notes, and a **snapshot** of the client, bank and sender details.
- **InvoiceItems**: the lines of an invoice (description, qty, rate), kept in the order typed.

Invoices copy the client details instead of pointing at them, so editing or deleting a saved client never changes an invoice you already issued.

## API conventions

Every response uses one envelope:

```jsonc
// success
{ "success": true, "data": { ... } }

// failure
{ "success": false, "error": { "status": 400, "code": "VALIDATION_ERROR", "message": "...", "details": [ { "field": "client.name", "message": "..." } ] } }
```

- Bodies and queries are validated with zod. Validation failures return `400` with field-level `details`.
- Error codes live in `src/lib/error-codes.lib.ts`. Throw through `ApiError` (`src/lib/error.lib.ts`) rather than replying by hand.
- Private routes call `await request.requireAuth()` first. A global hook only decodes the token to enrich logs; it never rejects.
- Successful responses use `sendSuccess(reply, data, status?)`.

### Endpoints

`GET /api` returns the full list with query, body and return shapes. The list is hand-written in `src/lib/api-docs.lib.ts`. On startup the server logs any registered route that is missing from it.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/`, `/health` | Basic check, and a liveness plus database check (`503` if the DB is down). `/health` is not rate limited |
| GET | `/api` | Endpoint list. Open in development, sign-in required in production |
| POST | `/auth/login` | Email and password in, access token out, refresh cookie set |
| POST | `/auth/refresh` | Swap the refresh cookie for a new access token (rotates the cookie) |
| POST | `/auth/logout` | Revoke the session and clear the cookie. Always succeeds |
| GET | `/me` | The signed-in user |
| GET, PUT | `/profile` | Your details, bank, notes, currency, `dueDays` |
| GET | `/clients` | Saved clients, A to Z |
| POST | `/clients` | Save a client (`409` if the name exists) |
| PUT, DELETE | `/clients/:id` | Replace or delete a saved client |
| GET | `/invoices` | Invoices without line items. Query: `q`, `page`, `per_page` |
| GET | `/invoices/next-number` | The number a new invoice should get, e.g. `INV-2026-014` |
| GET | `/invoices/:id` | One invoice with line items and totals |
| POST | `/invoices` | Save a new invoice (`409` if the number is taken) |
| PUT | `/invoices/:id` | Replace the whole invoice, line items included |
| DELETE | `/invoices/:id` | Delete an invoice and its line items |

### Invoice shape

```jsonc
{
  "number": "INV-2026-001",
  "issueDate": "2026-12-07",           // YYYY-MM-DD
  "dueDate": "2026-12-21",
  "currency": "NGN",                   // NGN | USD
  "project": "Website",
  "clientId": null,                    // optional link to a saved client
  "client": { "name": "", "email": "", "address": "" },
  "items": [ { "description": "Design", "qty": 1, "rate": 350000 } ],
  "deposit": 0,
  "bank": { "holder": "", "number": "", "bank": "" },
  "from": { "name": "", "email": "", "phone": "" },
  "notes": ""
}
```

Responses add `id`, `items[].id`, `items[].amount`, `subtotal`, `depositApplied`, `balance`, `createdAt` and `updatedAt`.

### Rules worth knowing

- **Money** is stored as `DECIMAL`. Each line is `qty x rate` rounded half-up to the cent; the subtotal is the sum of the rounded lines. A deposit never exceeds the subtotal.
- **Invoice numbers** are `INV-<year>-NNN`. The next number is one more than the highest saved for the current year (in `TIMEZONE`), so it restarts at 001 each January. Numbers typed by hand that don't follow the pattern are ignored. Nothing is reserved until an invoice is saved.
- **PUT replaces everything**, so send the whole invoice every time.
- **Blank lines** (no description and a rate of 0) are dropped on save.
- **Saved-client link**: if `clientId` points at a client that was deleted meanwhile, the invoice is saved with no link rather than failing.

## Authentication

1. `POST /auth/login` returns `data.accessToken` (a 15-minute JWT) and sets an httpOnly `refresh_token` cookie (`SameSite=Lax`, `Secure` in production).
2. Send the access token as `Authorization: Bearer <token>`.
3. When it expires, `POST /auth/refresh` (cookie only) returns a new access token and **rotates** the refresh token.
4. `POST /auth/logout` revokes the session.

Important behaviours:

- Refresh tokens are **single use**. Re-using one revokes every session for that user, so clients must never fire two refreshes at once.
- Limits per IP: login **5 per minute**, refresh **30 per minute**, everything else the global limit (default 100 per 15 minutes). `/health` and CORS preflights are not limited.
- There is no sign-up route: the only account is the one the seed creates.
- Cookies are shared across subdomains only when the front end and API share a registrable domain.
- Native apps (phones, desktop) don't keep browser cookies; the client has to store the `refresh_token` cookie value itself and send it back as a `Cookie` header.

## CORS

Configured in `src/plugins/cors.ts` from `CORS_ORIGIN`.

- In production list **exact origins**, no paths: `CORS_ORIGIN=https://invoices.example.com,https://www.example.com`
- `*` is honoured only outside production.
- Matching ignores case and trailing slashes. `www.` and non-`www` are different origins.
- A blocked origin logs `CORS: origin not allowed` with the origin and the allowed list. Start there when the browser says "blocked by CORS policy".
- Allowed methods: `GET, POST, PUT, DELETE, PATCH`, with credentials.

## Working with it

**Add an endpoint**

1. Create the handler in `src/routes/<area>/`, with zod schemas for body, params and query.
2. Register it in `src/routes.ts`.
3. Add its entry to `ENDPOINTS` in `src/lib/api-docs.lib.ts`.
4. Add the matching call to the client app.

**Change the database**

```bash
# edit prisma/schema/*.prisma, then
npx prisma migrate dev --name describe_change
npx prisma generate
```

**zod v4 gotcha:** `.default()` inside `.partial()` re-applies the default, so a partial update can silently reset fields. This API avoids it because invoices, clients and the profile are always replaced whole (PUT), never patched. If you add a PATCH, define the fields once without defaults, build the create schema with `.extend({...defaults})` and the update schema with `.partial()`.

## Deployment

Any Node host works (Render, Railway, Fly, a VPS). Build with `npm run build:ts`, start with `npm start`, and point the health check at `/health`.

Production checklist:

- [ ] `NODE_ENV=production`
- [ ] A strong `ACCESS_SECRET`
- [ ] `CORS_ORIGIN` lists the real front-end origins exactly
- [ ] `TRUST_PROXY=true` if the API sits behind a proxy or load balancer
- [ ] `npx prisma migrate deploy`
- [ ] `npm run db:seed` once to create your account
- [ ] The front end and API share a registrable domain (the refresh cookie is `SameSite=Lax`)
- [ ] Postgres is backed up (this is your invoice history)

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Exits with "Invalid environment variables" | A required variable is missing or malformed. The log lists each one |
| Browser: "blocked by CORS policy" | `CORS_ORIGIN` does not match the page origin exactly. Check the `CORS configured` log line |
| Route returns 404 | Not registered in `src/routes.ts` |
| Log warns "Routes missing from api-docs" | Add the entry to `ENDPOINTS` in `src/lib/api-docs.lib.ts` |
| `409` on saving an invoice | That invoice number already belongs to another invoice |
| Everyone gets signed out | A refresh token was reused (two refreshes at once), which revokes all sessions |
| Cookie not set or not sent | Origins not on the same registrable domain, or a `Secure` cookie over plain HTTP |
| `429` on login | The 5 attempts per minute limit |
| `429` for everyone behind a proxy | `TRUST_PROXY` not set, so all clients share the proxy's IP |
