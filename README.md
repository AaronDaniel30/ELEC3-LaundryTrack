# 1. LaundryTrack — Laundry Shop Order Tracking System

A web-based laundry order and claim-stub tracking system for ELEC3 Node.js Case Study 20, Pangasinan State University, BSIT IV, SY 2026–2027.

**Live website:** https://laundrytrack-elec3.onrender.com/  
**Repository:** https://github.com/AaronDaniel30/ELEC3-LaundryTrack  
**Instructor:** Carl Gustaf Patrik B. Ferrer

Academic demonstration only. All payment transactions use Xendit test mode; use fictional customer data.

## 2. Problem, objectives and intended users

Paper claim stubs and manual order records make it difficult for laundry staff to track orders, calculate charges consistently and answer customer status inquiries. LaundryTrack provides a central record of each order from intake to pickup.

Objectives:
- Record customer, service, weight and calculated charges in a database.
- Track Received → Washing → Ready → Claimed and prevent invalid transitions.
- Let customers check their own orders or track a claim code without logging in.
- Generate QR claim stubs and support GCash test checkout.
- Provide owners with daily sales and staff with operational pickup reports.

| User | Responsibilities |
|---|---|
| Owner | Manage orders and rates; view users, payment history and financial/operational reports. |
| Staff | Record and process orders, view customers and payments, and manage unclaimed laundry. |
| Customer | Register, sign in, see own orders, generate own QR stub, and initiate test payments. |
| Guest | Look up a laundry status using a valid claim code. |

## 3. Features

- Customer registration, authentication, role-specific workspaces, session restoration and logout.
- Order creation, search, filtering, weight-based pricing, editing/deletion of eligible received orders and sequential status updates.
- Unique claim code and guest tracking without customer details.
- QR image preview and PNG download using goQR.
- Customer-specific GCash test checkout, payment history and server-side status refresh. A payment does not change laundry status.
- Daily simulated sales, date filtering, service popularity, unclaimed laundry, CSV export and browser printing.
- Light/dark mode, responsive interface, architecture and AI comparison pages.

| Feature evidence | Screenshot |
|---|---|
| Order intake | [Order list](docs/screenshots/orders/laundry_order.png) |
| Automatic pricing | [Price computation](docs/screenshots/orders/price_computation.png) |
| Tracking | [Claim lookup](docs/screenshots/orders/claim_stub_lookup.png) · [Status tracking](docs/screenshots/orders/status_tracking.png) · [Customer orders](docs/screenshots/orders/customer_orders.png) |
| QR claim stub | [Generation](docs/screenshots/goqr/goqr_generated.png) · [Download](docs/screenshots/goqr/goqr_download.png) · [Tracking](docs/screenshots/goqr/goqr_tracking.png) |
| Test payment | [Pay button](docs/screenshots/payments/customer_payment.png) · [Checkout](docs/screenshots/payments/xendit_checkout.png) · [Success](docs/screenshots/payments/xendit_payment_success.png) · [Paid record](docs/screenshots/payments/payment_paid.png) · [Provider transaction](docs/screenshots/payments/xendit_transaction.png) |
| Reports | [Owner](docs/screenshots/reports/owner_reports.png) · [Daily sales](docs/screenshots/reports/daily_sales.png) · [Unclaimed](docs/screenshots/reports/unclaimed_laundry.png) · [CSV](docs/screenshots/reports/report_csv.png) · [Print](docs/screenshots/reports/printable_reports.png) · [Staff](docs/screenshots/reports/staff_reports.png) |

Screenshots document development/testing. The provider checkout screenshot alone is not proof of backend verification; the paid order record is separate evidence. See [final verification checklist](docs/final-verification.md) for outstanding online tests.

## 4. Tech stack

| Layer | Technology |
|---|---|
| Language/runtime | JavaScript, ES modules; Node.js 22 LTS or newer (development used 24.x) |
| Web framework | Express 5 (`express` ^5.3.0) |
| Security middleware | Helmet (`helmet` ^8.3.0), custom authentication and rate limiting |
| Database | SQLite via built-in `node:sqlite`, isolated in a worker thread |
| Frontend | HTML, CSS, vanilla JavaScript, Tailwind CSS 4 (`tailwindcss`, `@tailwindcss/cli` ^4.3.5) |
| Testing | `node:test`, `node:assert/strict`, HTTP `fetch`, isolated in-memory databases, mocked external services |
| Hosting / collaboration | Render Web Service; Git and GitHub feature branches and pull requests |

## 5. System architecture

[Live architecture page](https://laundrytrack-elec3.onrender.com/architecture.html) · [Repository architecture page](docs/architecture.html) · [Compare page](https://laundrytrack-elec3.onrender.com/compare.html)

```mermaid
flowchart TD
    U[Owner / Staff / Customer / Guest] -->|HTTPS| H[Render Web Service]
    H --> F[HTML / Tailwind / JavaScript]
    F -->|JSON and session cookie| B[Express routes and middleware]
    B --> S[Controllers and services]
    S -->|Async worker messages| D[(SQLite)]
    S -->|HTTPS PNG request| Q[goQR]
    S -->|HTTPS Payment Sessions API| X[Xendit Test Mode]
    X -.->|Webhook: verification pending| B
```

Local development → GitHub branch and reviewed PR → main → Render build → live URL. Order pricing and role checks run on the server; frontend previews are not trusted. The SQLite worker runs synchronous prepared statements outside the web request thread and communicates through promises. Xendit payment completion is verified by server-to-server retrieval; automatic webhook delivery is not yet verified.

## 6. Course topics map

| Required topic | File and function / implementation |
|---|---|
| JavaScript fundamentals | `src/services/orders.js`: `calculatePrice`, `canAdvance`, `seedDemoOrders`; constants, arrays, objects, conditions, loops and arithmetic. |
| Functions and methods | `src/services/reports.js`: `salesReport` uses `map`, `find`, `reduce`; `reportRange` uses a local parser and arrow function. |
| Callback functions | `src/db/database.js`: `openDatabase`, `worker.on('message', ...)` and `worker.on('exit', ...)` are Node event callbacks; `public/js/home.js` uses browser event handlers. |
| Synchronous vs asynchronous | `calculatePrice` is a synchronous CPU-only helper; `openDatabase` uses async directory creation and worker promises. `src/db/worker.js` uses `DatabaseSync` within a separate worker. |
| Promises and async/await | `public/js/home.js`: startup `api('/api/auth/me').then(...).catch(...).finally(...)`; `src/services/payments.js`: `startPayment`, `reconcile` use async/await. |
| Error handling | `src/services/orders.js`: `orderError`, validation `throw`; `src/db/database.js`: `close` uses `finally`; `src/middleware/errorHandler.js`: JSON error middleware. |
| Modules | `package.json` declares `type: module`; `src/app.js`, `src/routes/`, `src/services/` use `import` and `export`. CommonJS uses `require`/`module.exports`; it is not mixed into this ESM application. |
| npm / package.json | Runtime and development dependencies and `prestart`, `start`, `dev`, `test`, `seed`, `build:css` scripts. |
| Built-in modules | `src/db/database.js`: `node:path`, `node:fs/promises`, `node:worker_threads`; `src/services/password.js`: `node:crypto` and `node:util`; `src/server.js`: `node:events`. |
| HTTP / REST / JSON | `src/routes/orders.js`: `createOrderRouter`, GET/POST/PUT/PATCH/DELETE; `src/app.js` mounts `/api` resource routes. |
| Middleware | `src/app.js`: `express.json`, `express.urlencoded`, `express.static`, Helmet; `src/middleware/logger.js`: `requestLogger`; `src/middleware/auth.js`: `requireAuth`, `requireRole`, `requireJson`; `src/middleware/errorHandler.js`: `errorHandler`. |
| Git and GitHub | Repository branches, commits, reviewed PRs and individual contributions; see section 16 and repository history. |

## 7. RESTful API

Base URL: `http://localhost:3000` locally or the deployed HTTPS URL. Protected requests use the HttpOnly `laundrytrack_session` cookie from login. JSON requests require `Content-Type: application/json`. In the examples, `...` indicates omitted response fields; examples are illustrative, not captured API results. Monetary fields are integer centavos unless stated otherwise. `Own` means the signed-in customer's own order.

| Method | Path | Description | Request body / query | Example response | Required role |
|---|---|---|---|---|---|
| GET | `/api/health` | Check server | — | 200 `{"success":true,"system":"LaundryTrack","status":"running",...}` | Public |
| POST | `/api/auth/register` | Register customer | `{"fullName":"Demo Customer","email":"new@example.com","password":"<demo password>"}` | 201 `{"message":"Account created successfully.","user":{...}}` | Public |
| POST | `/api/auth/login` | Sign in | `{"email":"demo.customer01@example.com","password":"<demo password>"}` | 200 `{"message":"Login successful.","user":{...}}` + cookie | Public |
| GET | `/api/auth/me` | Session profile | — | 200 `{"user":{...}}` | Signed in |
| POST | `/api/auth/logout` | End session | `{}` | 204 no body | Signed in |
| GET | `/api/users` | User directory | — | 200 `{"count":60,"users":[...]}` | Owner |
| GET | `/api/users/customers` | Active customer directory | — | 200 `{"count":20,"customers":[...]}` | Owner, staff |
| GET | `/api/orders` | List orders | — | 200 `{"orders":[...]}` | Owner, staff, customer (own) |
| GET | `/api/orders/:id` | Order detail | — | 200 `{"order":{"id":1,"status":"received",...}}` | Owner, staff, customer (own) |
| POST | `/api/orders` | Create order | `{"customerId":1,"weight":5,"serviceId":"fold"}` | 201 `{"order":{"total":35000,"status":"received",...}}` | Owner, staff |
| PUT | `/api/orders/:id` | Edit eligible received order | Same fields as create | 200 `{"order":{...}}` | Owner, staff |
| PATCH | `/api/orders/:id/status` | Advance one status | `{"status":"washing"}` | 200 `{"order":{"status":"washing",...}}` | Owner, staff |
| DELETE | `/api/orders/:id` | Delete eligible received order | — | 204 no body | Owner, staff |
| GET | `/api/orders/track/:code` | Public claim lookup | Claim code in path | 200 `{"order":{"claim_code":"LT-<24 hex digits>","status":"ready",...}}` | Public |
| GET | `/api/orders/:id/qr` | QR claim-stub image | — | 200 `image/png` | Owner, staff, customer (own) |
| GET | `/api/services` | List service rates | — | 200 `{"services":[...]}` | Signed in |
| PUT | `/api/services/:id` | Change a rate | `{"rate":7000}` | 200 `{"service":{...}}` | Owner |
| GET | `/api/payments` | Payment history | — | 200 `{"payments":[...]}` | Owner, staff, customer (own) |
| GET | `/api/payments/orders/:id` | Latest payment attempt | — | 200 `{"payment":null}` or payment object | Owner, staff, customer (own) |
| POST | `/api/payments/orders/:id/checkout` | Start/reuse test checkout | `{}` | 200 `{"payment":{"status":"pending","checkout_url":"https://...",...}}` | Customer (own) |
| POST | `/api/payments/orders/:id/refresh` | Verify provider status | `{}` | 200 `{"payment":{"status":"paid",...}}` | Owner, staff, customer (own) |
| POST | `/api/payments/webhook` | Provider notification | Xendit JSON event + `x-callback-token` header | 200 `{"received":true}` on accepted event | Verified provider token; online verification pending |
| GET | `/api/reports/sales` | Sales and analytics | `?from=YYYY-MM-DD&to=YYYY-MM-DD` | 200 `{"simulated":true,"totals":{...},"daily":[...],...}` | Owner |
| GET | `/api/reports/sales.csv` | Sales CSV | Same date query | 200 CSV attachment | Owner |
| GET | `/api/reports/unclaimed` | Outstanding laundry | — | 200 `{"total":1,"counts":{...},"rows":[...]}` | Owner, staff |
| GET | `/api/reports/unclaimed.csv` | Outstanding laundry CSV | — | 200 CSV attachment | Owner, staff |

Errors use `{"error":"..."}`. Codes: 400 invalid data, 401 missing/invalid authentication, 403 forbidden role, 404 missing or inaccessible record, 409 state conflict, 429 authentication rate limit, 500 unexpected internal error, 502 provider verification/network failure, 503 unconfigured/unavailable service. Registration returns 201, successful deletes/logout return 204. Weight is 0.1–1,000 kg in 0.1 kg steps. Order edit/delete requires Received status and no payment history. Reports accept at most 31 inclusive days in Asia/Manila.

## 8. External APIs and payments

| Service | Purpose | Key |
|---|---|---|
| [goQR](https://goqr.me/api/) — `https://api.qrserver.com/v1/create-qr-code/` | PNG QR claim stub generated server-side; timeout, bounded cache and coalesced requests. Only claim code or public tracking URL is sent. | No key |
| [Xendit Payment Sessions](https://docs.xendit.co/docs/payment-sessions-overview) | GCash hosted test checkout in PHP; create session and retrieve its status. | Secret development key; webhook token for callbacks |

The saved order total determines the payment amount. A pending checkout is reused. Ambiguous creation failures are marked for review to prevent duplicate payments. The backend checks provider session details rather than trusting a browser redirect. The QR code contains a claim number locally and a public tracking link when `PUBLIC_BASE_URL` is configured. Test-mode checkout and a successful local integrated payment were demonstrated; live automatic callback delivery is **pending**. Manual **Refresh payment** is the implemented fallback. See [payment integration notes](docs/payment-integration.md) and [final verification](docs/final-verification.md). Email notifications, refunds and real-money payments are not implemented.

## 9. Installation and run (Windows PowerShell)

Install Node.js 22 LTS or newer and Git. Obtain repository access if private.

```powershell
git clone https://github.com/AaronDaniel30/ELEC3-LaundryTrack.git
cd ELEC3-LaundryTrack
npm ci --include=dev
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run build:css
$env:DEMO_PASSWORD = Read-Host "Enter a new demo password (12+ characters)"
npm run seed
Remove-Item Env:DEMO_PASSWORD
npm start
```

Open http://localhost:3000. To use development watch mode, stop the running server (`Ctrl+C`), then run `npm run dev`. `npm start` automatically runs `prestart` (`npm install`) before launching the server. The existing compiled stylesheet is tracked; rebuild when editing CSS or frontend classes. Configure the Xendit test key privately in `.env` if payment testing is needed.

## 10. Environment variables

These first six settings match `.env.example`. Never commit `.env` or actual secret values.

| Variable | Default/example | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP server port; Render supplies its own. |
| `DEMO_PASSWORD` | Blank | Password used to create seeded fictional accounts (12+ characters). |
| `DEMO_SEED` | `false` | Set `true` for automatic sample seeding at startup. |
| `PUBLIC_BASE_URL` | Blank locally | HTTPS origin for QR tracking; deployed value is `https://laundrytrack-elec3.onrender.com`. |
| `XENDIT_SECRET_KEY` | Blank | Test secret key only, kept server-side. |
| `XENDIT_WEBHOOK_TOKEN` | Blank | Verification token from Xendit; required for authenticated callbacks. |

Additional runtime/hosting settings: `DB_PATH` (optional SQLite path, default `data/laundrytrack.sqlite`), `NODE_ENV` (`production` on HTTPS hosting for secure cookies), `NODE_VERSION` (Render runtime selection, `24.20.0` recommended for this project). These additional settings are not currently listed in `.env.example`.

## 11. Database setup and sample data

Schema: [`src/db/schema.js`](src/db/schema.js). `src/db/seed.js` calls demo user, order and sample-payment seeders. Tables are created on opening the SQLite database. Amounts use centavos; `weight_units` uses tenths of a kilogram.

| Table | Key fields and relationships |
|---|---|
| `users` | `id` PK, unique email, full name, salted scrypt password hash, role, active flag |
| `sessions` | `token_hash` PK, `user_id` FK → users, expiry; transient authentication data |
| `service_rates` | `id` PK, service name, rate in centavos/kg |
| `orders` | `id` PK, unique claim code, customer/creator FKs → users, service FK → service_rates, weight, saved rate, total, status, timestamps, unique demo key |
| `payments` | `id` PK, `order_id` FK → orders, unique reference, amount, status, optional provider session and checkout URL, timestamps; partial unique index prevents multiple active/paid attempts |

Run `npm run seed` with `DEMO_PASSWORD` configured. Existing demo records are skipped by their stable identifiers; passwords for existing accounts are not reset by reseeding.

| Record type | Fresh seeded target | Observed local Phase 12 count |
|---|---:|---:|
| Owner | 20 | 20 |
| Staff | 20 | 20 |
| Customer | 20 | 23 |
| Total users | 60 | 63 |
| Orders | 30 | 33 |
| Payment attempts | 20 | 22 |
| Service rates | 4 reference types | 4 (previous count) |

The 20 seeded payment attempts are synthetic failed/expired examples with `LT-DEMO-PAY-` references; no synthetic paid transactions are inserted. The two additional local payment records were one paid and one pending. A fresh Render database may have zero paid payments, so zero sales can be correct. Local integrity check returned `ok`, foreign key violations: 0. See [database verification](docs/database-verification.txt). Live counts must be checked separately.

| Demo role | Email | Password |
|---|---|---|
| Owner | `demo.owner01@example.com` | Demo password configured at seed time |
| Staff | `demo.staff01@example.com` | Same configured demo password |
| Customer | `demo.customer01@example.com` | Same configured demo password |

Share current demonstration credentials privately with the instructor. Never use personal passwords, production keys or real customer data. A public demo with a shared password is not production security.

## 12. Testing

```powershell
npm test
node --test scripts/compare-workflow.mjs
```

The regular suite covers authentication, role restrictions, password hashing, session handling, database constraints, price boundaries, order workflows, seeding, QR caching and errors, mocked payment sessions/webhooks, reports, CSV and REST integration. The comparison runner separately checks seven shared order rules against the untouched baseline and engineered services.

**Latest verified regular-suite result: 95 tests passed, 0 failed (100% passing).** The group ran `npm test` locally on `main` at merge commit [`aefc104`](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/commit/aefc104), after merging PR #12.

| Test result | Count |
|---|---:|
| Total tests | 95 |
| Passed | 95 |
| Failed | 0 |
| Cancelled | 0 |
| Skipped | 0 |
| Todo | 0 |

Run duration: approximately 16.15 seconds in the recorded local run. The additional order tests are in [`test/orders.test.js`](test/orders.test.js):

| Contributor | Additional tests | Pull request |
|---|---|---|
| Kaela Ashley Nicole Zabat | Fractional laundry weight pricing; rejection of inactive customers | [#9](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/pull/9) |
| Mikko Catinguel | Rounding a custom service rate to the nearest centavo; rejection of unchanged and unknown status transitions | [#12](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/pull/12) |

All four additional tests passed in the 95-test run.

- [Test results](docs/test-results.txt) — archived test log from the earlier documentation submission; the latest 95-test run is summarized above.
- [Earlier authentication test screenshot](docs/screenshots/testing/authentication_test.png)
- [Final test screenshot](docs/screenshots/testing/final_test_results.png) — earlier captured test evidence; the latest 95-test run is summarized above.
- [Comparative test results](docs/comparison-test-results.txt) and [comparison methodology](docs/ai-comparison.md).

Mocked API tests do not establish successful real webhook delivery. See [final verification](docs/final-verification.md) for the remaining smoke tests and evidence.

## 13. Deployment

Render Web Service: https://laundrytrack-elec3.onrender.com/. The group has deployed the landing page. Recommended configuration:

| Setting | Value |
|---|---|
| Repository / branch | `AaronDaniel30/ELEC3-LaundryTrack` / `main` |
| Build command | `npm ci --include=dev && npm run build:css` |
| Start command | `npm start` |
| Health check | `/api/health` |
| Instance | Free |
| Environment | `NODE_ENV=production`, `DEMO_SEED=true`, new demo password, test Xendit key, public base URL; webhook token when obtainable |

Connect GitHub to Render, configure settings, deploy, then verify health, all user roles, order workflow, reports and public pages. No custom PORT is necessary. Keep the executable AI baseline outside the public folder. Add the live URL to the GitHub About box and class sign-up sheet.

Render Free can sleep after 15 minutes of inactivity, causing a cold start. Local files (including SQLite) are lost on spin-down, restart or redeploy. Seed data is regenerated when configured; new orders and test payment records are not durable. See [Render free-tier limits](https://render.com/docs/free). This is an academic demo, not a production payment or data storage system.

Webhook endpoint: `https://laundrytrack-elec3.onrender.com/api/payments/webhook`. Xendit test callback reached the server but returned 401 Invalid webhook token. The provider dashboard then showed an error while accessing configuration. Verify token availability and callback payload compatibility before enabling automatic payment updates; use manual status refresh in the meantime. No claim of completed online webhook verification is made.

## 14. AI Slop vs. engineered comparison

Original prompt: [`ai-slop/prompt.txt`](ai-slop/prompt.txt). The original [`ai-slop/index.html`](ai-slop/index.html) was kept unchanged and is not served by Express. See [Compare page](https://laundrytrack-elec3.onrender.com/compare.html) and [detailed comparison](docs/ai-comparison.md).

| Before — desktop | After — desktop |
|---|---|
| ![Original desktop](public/project-evidence/before-desktop.png) | ![Engineered desktop](public/project-evidence/after-desktop.png) |

| Before — mobile | After — mobile |
|---|---|
| ![Original mobile](public/project-evidence/before-mobile.png) | ![Engineered mobile](public/project-evidence/after-mobile.png) |

| Criterion | AI baseline | Engineered system |
|---|---|---|
| Code structure | Single HTML with CSS and JS | Separate routes, services, middleware, frontend and database |
| Readability | Combined markup and script | Named functions and modules; some compact files remain |
| Validation | Browser constraints and basic JS checks | Server checks customer, service, weight and state |
| Error handling | Storage and input notices | Standard JSON errors, timeout and API failure handling |
| Security | Browser storage, no authentication | Hashed passwords, sessions, role checks and private API data |
| Accessibility | Labels and basic focus states | Labels, focus styles and live feedback; full audit pending |
| Responsiveness | Media queries and scrollable table | Responsive workspace; mobile table remains dense |
| Performance | Local-only, no network | Worker-based SQLite, QR cache; no measured speed advantage claimed |
| Tests | Shared scenarios: 3/7 rules met | Shared scenarios: 7/7 rules met; 95 confirmed regression tests |
| Documentation | Original prompt and screenshots | Architecture, API table, setup, testing and deployment notes |

Shared workflow tests check basic pricing, minimum weight, zero weight, bypassed invalid weight increment, skipped status, reversed claimed status and deletion of a claimed order. Baseline passed the first three; engineered service passed all seven in the reconstructed version. The DOM adapter deliberately bypasses native form validation in the invalid-increment test. Re-run on the final repository. Screenshot viewport/device pixel ratio matching is not independently confirmed; no measured performance benchmark or complete accessibility audit is claimed.

## 15. AI usage disclosure

ChatGPT was used for the original one-prompt baseline, planning, code scaffolding, implementation suggestions, installers, debugging, test design, interface/architecture examples and documentation drafts. The group ran commands, reviewed changes, tested features and gathered screenshots on its own machines. AI-generated code and documentation must be checked against the running system; known limitations are disclosed instead of representing all features as verified. No additional AI tool or skill is claimed without confirmation from the group. Each member must understand and explain their actual contribution during the defense.

## 16. Contributors

LaundryTrack has four verified GitHub contributors. The table distinguishes assigned work areas from the confirmed additional test contributions.

| Member | GitHub | Role / contribution area | Non-merge commits shown in Contributors graph* |
|---|---|---|---:|
| Kaela Ashley Nicole Zabat | [zabatkaela](https://github.com/zabatkaela) | Group coordination; assigned UI/UX, external integration and report work; added fractional-weight pricing and inactive-customer validation tests ([PR #9](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/pull/9)). | 1 |
| Adrian Romeo Manangan | [adrianmanangan3-hash](https://github.com/adrianmanangan3-hash) | Database and authentication; later local integration, regression testing, payment, reports and deployment setup. | 12 |
| Aaron Daniel Legayo | [AaronDaniel30](https://github.com/AaronDaniel30) | Repository setup, baseline, Node.js foundation and assigned order/API work. | 3 |
| Mikko Catinguel | [catinguelmikko](https://github.com/catinguelmikko) | Unit testing and quality assurance; added monetary rounding and invalid status transition tests in `test/orders.test.js` ([PR #12](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/pull/12), commit `c6e7c09`). | 1 |
| **Total** | **4 contributors** | | **17** |

\* Snapshot from the group's December 8, 2026 GitHub Insights → Contributors screenshot, using the last-three-months filter and excluding merge commits. Counts may change as the repository is updated. See the [GitHub Contributors graph](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/graphs/contributors) and [pull request history](https://github.com/AaronDaniel30/ELEC3-LaundryTrack/pulls?q=is%3Apr+is%3Aclosed) for attribution. Assigned areas describe project responsibilities, not proof of individual authorship of every module. Each member should be able to explain their actual contribution. If the repository is private, invite the instructor as a collaborator.
