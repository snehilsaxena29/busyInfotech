# Architecture

## Moving pieces and how they talk to each other
- **Client (`app/client`)**: React + TypeScript + Vite single-page application styled with Tailwind CSS and `shadcn/ui`. Communicates with the backend over HTTPS using JSON REST endpoints (`/api/*`) and attaches a JWT `Authorization: Bearer <token>` header for authenticated requests.
- **Server (`app/server`)**: Express + TypeScript REST API structured into routes, middleware (JWT auth, role/ownership guards, Zod request validation, centralized error handling), and domain services (invoice lifecycle state machine, bulk generation, dashboard aggregations). Talks to PostgreSQL via Prisma Client.
- **Database**: Managed PostgreSQL (Neon) storing users, subscriptions, collaborators, invoices, credit notes, and the append-only invoice event timeline.

## Where each piece runs
- **Client**: Browser (deployed as a static SPA on Vercel; Vite dev server with `/api` proxy locally).
- **Server**: Node.js runtime (deployed on Render; `tsx watch` locally).
- **Database**: Neon managed PostgreSQL.

## Request path for one representative user action (end to end)
*(To be completed once the first domain endpoint—e.g. `POST /api/invoices/:id/issue` or `POST /api/subscriptions`—is implemented in Phase 2/3.)*

## What we decided *not* to build, and why
- **Caching layer (e.g., Redis)**: Unnecessary for a few hundred customers; indexed PostgreSQL queries run in single-digit milliseconds, and avoiding a cache eliminates stale-read risks on financial state and extra deployment overhead.
- **GraphQL**: REST endpoints map cleanly to the domain resources and keep request validation (Zod) and role/ownership middleware straightforward.
- **Background job queue for bulk invoicing**: Synchronously generating invoices for a few hundred active subscriptions inside a database transaction/loop is fast enough without introducing a worker queue.
- **Optional stretch features**: Multi-currency, tax calculation, proration, and customer self-service portal are deferred unless all 10 core goals are completed with time to spare.
