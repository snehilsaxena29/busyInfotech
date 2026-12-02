# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

---

## Phase 1: Project Setup & Schema Design

### Prompt 1.1 - Architecture & Stack Discussion
**Prompt:**
> We are building a Subscription Billing system which is an assignment for a placement drive. I'm thinking of an Express backend with PostgreSQL and a React frontend. Do we need caching, and how should we structure the stack and build order?

**What I got:**
A recommended stack refinement (TypeScript on both sides, Prisma ORM, Vite + React + Tailwind + shadcn/ui, Zod validation, JWT auth), confirmation that caching (e.g. Redis) is unnecessary at a few hundred customers, and a dependency-ordered 10-phase build plan.

**What I corrected / decided:**
Locked in the stack without caching and agreed on incremental Git commits and updating `docs/` as each phase completes.

---

### Prompt 1.2 - Monorepo Scaffold
**Prompt:**
> Create a new folder in the root and set up the monorepo in that with an Express backend and React frontend (TypeScript). Configure Prisma with PostgreSQL and add shadcn/ui and Tailwind.

**What I got:**
An `app/` monorepo using npm workspaces (`server` and `client`), Express + TypeScript + Prisma configured for PostgreSQL, Vite + React + TypeScript with Tailwind CSS v4, and `shadcn/ui` initialized.

**What went wrong & what I corrected:**
During the initial `npm run build`, the Vite 8 / TypeScript 7 (`~7.0.2`) client build failed with `error TS5102: Option 'baseUrl' has been removed` in `tsconfig.app.json` and `tsconfig.json` (which had been added for `@/*` path alias setup). I removed `"baseUrl": "."` while keeping `"paths": { "@/*": ["./src/*"] }`, and both `server` and `client` builds passed.

---

### Prompt 1.3 - Full PostgreSQL Prisma Schema & Initial Migration
**Prompt:**
> Set up the full Prisma schema covering all 10 assignment requirements and run the initial migration against the remote PostgreSQL database.

**What I got:**
A complete `schema.prisma` with `User` (`BILLING_ADMIN`, `ACCOUNT_MANAGER`), `Subscription` (exact `Decimal(12, 2)` price, `archivedAt`), `SubscriptionCollaborator` (composite PK join table), `Invoice` (`DRAFT`, `ISSUED`, `PAID`, `VOID`, `alertDismissedAt`), `CreditNote`, and an append-only `InvoiceEvent` audit trail, plus the `20261130094734_init` migration applied to Neon PostgreSQL.

**What I noted / verified:**
The IDE's Prisma extension showed a warning on `url = env("DATABASE_URL")` because the extension targets Prisma 7+, while the project uses stable Prisma `6.19.3` where `url` in `schema.prisma` is required. Verified `prisma migrate dev` and `prisma generate` both succeeded cleanly.

---

## Phase 2: Auth & Roles

### Prompt 2.1 - JWT Auth, Role Guards & Login UI
**Prompt:**
> Set up Phase 2 (auth and roles): login and register endpoints along with JWT middleware, role guards, and a React frontend for login/auth and app navigation.

**What I got:**
Express auth routes (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/users`), `requireAuth` and `requireRole` middleware, `assertSubscriptionAccess` helper, plus a React `AuthContext`, `ProtectedRoute`, `AppLayout` sidebar shell, and `LoginPage`.

**What I noted / verified:**
Verified `npm run build` compiles both `server` and `client` cleanly. Confirmed `requireAuth` fetches the user from PostgreSQL on each request so deleted or role-changed accounts are caught immediately.

---

## Phase 3: Subscriptions & Collaborators

### Prompt 3.1 - Subscriptions CRUD, Archive/Restore & Collaborators
**Prompt:**
> Build Phase 3 (subscriptions and collaborators): CRUD API with archive/restore, server-side ownership enforcement, collaborator management, and the frontend list, create/edit dialog, and detail page.

**What I got:**
`/api/subscriptions` router with role-scoped listing, `assertSubscriptionAccess` on detail/edit, `BILLING_ADMIN`-only archive/restore and collaborator add/remove endpoints, plus `SubscriptionsPage`, `SubscriptionFormDialog`, and `SubscriptionDetailPage`.

**What I verified:**
Reviewed the authorization split (`requireRole` vs `assertSubscriptionAccess`), confirmed collaborators can edit subscription fields (except reassigning `ownerId`, which is admin-only), and verified `npm run build` passes.

---

## Phase 4: Invoices, Lifecycle State Machine, Credit Notes & Timeline

### Prompt 4.1 - Invoice CRUD, State Machine, Credit Notes & Immutable Timeline
**Prompt:**
> Implement Phase 4: Invoices CRUD APIs, lifecycle state machine (`Draft → Issued → Paid`, `Void` with reason, `CreditNote` on `Paid`), append-only audit trail (`InvoiceEvent`), server-side rejection with clear error messages, and frontend UI (invoice list on subscription detail + `InvoiceDetailPage` with lifecycle buttons and timeline view).

**What I got:**
`invoiceService.ts` with transactional state transitions and `InvoiceEvent` logging, `/api/invoices` router with `BILLING_ADMIN` guards on lifecycle/credit-note actions, `InvoiceFormDialog`, `InvoiceStatusBadge`, updated `SubscriptionDetailPage`, and `InvoiceDetailPage`.

**What I verified:**
Confirmed `issue`/`pay`/`void`/`credit-note` routes are gated by `requireRole('BILLING_ADMIN')`, verified `dueDate` remains editable until `PAID` (clearing `alertDismissedAt` and logging `DUE_DATE_CHANGED`), and verified `npm run build` compiles both `server` and `client`.

---

## Phase 5: Collaborators & Demo Seed Data

### Prompt 5.1 - Collaborator Indicator & Demo Seed Script
**Prompt:**
> Check that all collaborator features are complete, add a clear Collaborator label in the subscriptions list, and create a seed script with demo users, subscriptions, invoices, credit notes, and timeline history.

**What I got:**
Added a "Collaborator" label on `SubscriptionsPage` for shared subscriptions and created `prisma/seed.ts` with 3 demo users (1 Billing Admin, 2 Account Managers), 4 subscriptions (monthly, annual, archived, shared), and invoices in every state (`Draft`, `Issued`, `Overdue`, `Paid` + credit note, `Void`).

**What I verified:**
Ran `npx prisma db seed` against the remote Neon PostgreSQL database and confirmed the demo records were created cleanly.

---

## Phase 6: Server-Side Invoice Search, Filter, Sort & Pagination

### Prompt 6.1 - Finding Invoices on the Server
**Prompt:**
> Build server-side invoice search (customer name and billing email), filters (status, overdue, owning account manager), sorting (due date, amount, status), and pagination with total match counts, plus the `InvoicesPage` UI.

**What I got:**
`listInvoices` in `invoiceService.ts` wired to `GET /api/invoices` (scoped to owned/collaborated subscriptions for Account Managers) and `InvoicesPage.tsx` with a debounced search bar, filter dropdowns, sortable column headers, and Previous/Next pagination.

**What I verified:**
Confirmed `npm run build` compiled cleanly and verified pagination (`14` total invoices across 2 pages), search (`acme`), and overdue filters against the running server.

---

## Phase 7: Bulk Generation, CSV Export & Theme Toggle

### Prompt 7.1 - Bulk Invoice Generation, Receivables CSV & Voice Theme Toggle
**Prompt:**
> Implement bulk invoice generation with a per-subscription report (generated/skipped/failed), receivables CSV export, a React-only light/dark mode toggle using `useState`, `useEffect`, and `SpeechRecognition`, and expand dummy seed data for testing.

**What I got:**
`POST /api/invoices/bulk-generate` and `GET /api/invoices/export/receivables` (`BILLING_ADMIN` only), report modal and CSV download button on `InvoicesPage.tsx`, `ThemeVoiceToggle.tsx`, and an expanded `seed.ts` dataset (10 subscriptions, 14 invoices).

**What I noted / reviewed:**
Reviewed edge cases in `bulkGenerateCurrentPeriodInvoices` (per-subscription `try/catch` isolation vs. simultaneous-request race-condition trade-offs) and noted that `ThemeVoiceToggle.tsx` does not show an error message if `recognition.start()` throws synchronously.

---

## Phase 8: Dashboard

### Prompt 8.1 - Dashboard Aggregations, Breakdowns & 8-Week Chart
**Prompt:**
> Build the Dashboard backend (`/api/dashboard`) and frontend (`DashboardPage.tsx`) with headline numbers (issued this month, collected this month, receivables, overdue), breakdowns by status and plan, and an 8-week revenue chart.

**What I got:**
`dashboardService.ts` + `/api/dashboard` route computing role-scoped metrics with `Prisma.Decimal`, plus `DashboardPage.tsx` with 4 KPI cards, a Recharts bar chart for the last 8 weeks, and status/plan breakdown tables.

**What I verified:**
Reviewed how each headline metric is calculated (`issuedAt` for issued this month, `paidAt` for collected, `ISSUED` for receivables, `ISSUED` + `dueDate < today` for overdue) and verified `npm run build` passes cleanly.

---

## Phase 9: Overdue Alerts & Login Polish

### Prompt 9.1 - Overdue Invoice Alerts, Dismiss & Reappear Logic
**Prompt:**
> Build Phase 9 (overdue alerts): alert query, admin-only dismiss endpoint, reappear logic when `dueDate` changes, `AlertsPage` UI, and a live count badge in the navigation.

**What I got:**
`/api/alerts` (`GET` and `POST /:invoiceId/dismiss`), `AlertsContext.tsx` keeping the sidebar badge in sync across pages, and `AlertsPage.tsx`, paired with the `dueDate`-change reset of `alertDismissedAt` in `invoiceService.ts`.

**What I verified:**
Confirmed `npm run build` compiles both `server` and `client` cleanly and verified `InvoiceDetailPage` refreshes the alert badge after `Pay`, `Void`, or `Change Due Date` actions.

---

### Prompt 9.2 - Demo Login Quick-Fill & OTP Trade-off
**Prompt:**
> Add demo quick-fill buttons on the login page to save time during testing, and advise whether we should add email OTP verification on registration.

**What I got:**
Added **Demo Admin** (`admin@billing.demo`) and **Demo Manager** (`alex@billing.demo`) quick-fill buttons to `LoginPage.tsx`, and decided against adding email OTP since it is not required and would block reviewers testing with sample emails.

**What I verified:**
Verified `npm run build --workspace=client` passes cleanly.
