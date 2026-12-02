# Architecture

## Moving pieces and how they talk to each other
- **Client (`app/client`)**: React + TypeScript + Vite single-page application styled with Tailwind CSS and `shadcn/ui`. Communicates with the backend over HTTPS using JSON REST endpoints (`/api/*`) and attaches a JWT `Authorization: Bearer <token>` header for authenticated requests.
- **Server (`app/server`)**: Express + TypeScript REST API structured into routes (`auth`, `users`, `subscriptions`, `invoices`, `dashboard`, `alerts`), middleware (JWT auth, role/ownership guards, Zod request validation, centralized error handling), and domain services (`invoiceService` state machine, transactional audit logging, server-side search/filter/sort/pagination, bulk invoice generation, receivables CSV export, and `dashboardService` aggregations). Talks to PostgreSQL via Prisma Client.
- **Database**: Managed PostgreSQL (Neon) storing users, subscriptions, collaborators, invoices, credit notes, and the append-only invoice event timeline.

## Where each piece runs
- **Client**: Browser (deployed as a static SPA on Vercel; Vite dev server with `/api` proxy locally).
- **Server**: Node.js runtime (deployed on Render; `tsx watch` locally).
- **Database**: Neon managed PostgreSQL.

## Request path for one representative user action (end to end)
**Example: Updating a subscription (`PATCH /api/subscriptions/:id`)**
1. **Browser (`SubscriptionFormDialog.tsx`)**: User submits the edit form; `api.patch('/api/subscriptions/:id', payload)` attaches `Authorization: Bearer <jwt>` from `localStorage`.
2. **Express Router (`subscriptions.ts`)**: Router-level `requireAuth` middleware verifies the JWT signature, loads the user from PostgreSQL (`User`), and attaches `req.user` (failing closed with `401` if invalid).
3. **Authorization (`assertSubscriptionAccess`)**: Checks whether `req.user` is a `BILLING_ADMIN`, the subscription's `ownerId`, or listed in `SubscriptionCollaborator` (returning `404` if missing, `403` if unauthorized).
4. **Validation & Business Rules**: Zod parses and validates exact decimal `price` and fields; if `ownerId` is being changed, the handler verifies `req.user.role === 'BILLING_ADMIN'`.
5. **Persistence (`Prisma → PostgreSQL`)**: Prisma executes the `UPDATE` on `Subscription` and returns the updated record with `owner`, `collaborators`, and `_count.invoices`.
6. **Response**: Express returns `200 OK` JSON; the React list/detail page refreshes state. Any thrown `AppError` or `ZodError` is caught by `errorHandler` and returned as `{ error: string }` with the appropriate 4xx status.

## What we decided *not* to build, and why
- **Caching layer (e.g., Redis)**: Unnecessary for a few hundred customers; indexed PostgreSQL queries run in single-digit milliseconds, and avoiding a cache eliminates stale-read risks on financial state and extra deployment overhead.
- **GraphQL**: REST endpoints map cleanly to the domain resources and keep request validation (Zod) and role/ownership middleware straightforward.
- **Background job queue for bulk invoicing**: Synchronously generating invoices for a few hundred active subscriptions inside a database transaction/loop is fast enough without introducing a worker queue.
- **Email OTP verification on registration**: Not required by the 10 goals, and adding an email OTP gate would block reviewers testing registration with sample emails unless a live SMTP provider is configured.
- **Optional stretch features**: Multi-currency, tax calculation, proration, and customer self-service portal were left out to stay focused on the 10 core goals within the 2-day sprint.
