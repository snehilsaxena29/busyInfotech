# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

---

## Phase 1: Project Setup & Schema Design

### Prompt 1.1 — Architecture & Stack Discussion
**Prompt:**
> We are building a Subscription Billing system which is an assignment for a placement drive. I'm thinking of an Express backend with PostgreSQL and a React frontend. Do we need caching, and how should we structure the stack and build order?

**What I got:**
A recommended stack refinement (TypeScript on both sides, Prisma ORM, Vite + React + Tailwind + shadcn/ui, Zod validation, JWT auth), confirmation that caching (e.g. Redis) is unnecessary at a few hundred customers, and a dependency-ordered 10-phase build plan.

**What I corrected / decided:**
Locked in the stack without caching and agreed on incremental Git commits and updating `docs/` as each phase completes.

---

### Prompt 1.2 — Monorepo Scaffold
**Prompt:**
> Create a new folder in the root and set up the monorepo in that with an Express backend and React frontend (TypeScript). Configure Prisma with PostgreSQL and add shadcn/ui and Tailwind.

**What I got:**
An `app/` monorepo using npm workspaces (`server` and `client`), Express + TypeScript + Prisma configured for PostgreSQL, Vite + React + TypeScript with Tailwind CSS v4, and `shadcn/ui` initialized.

**What went wrong & what I corrected:**
During the initial `npm run build`, the Vite 8 / TypeScript 7 (`~7.0.2`) client build failed with `error TS5102: Option 'baseUrl' has been removed` in `tsconfig.app.json` and `tsconfig.json` (which had been added for `@/*` path alias setup). I removed `"baseUrl": "."` while keeping `"paths": { "@/*": ["./src/*"] }`, and both `server` and `client` builds passed.

---

### Prompt 1.3 — Full PostgreSQL Prisma Schema & Initial Migration
**Prompt:**
> Set up the full Prisma schema covering all 10 assignment requirements and run the initial migration against the remote PostgreSQL database.

**What I got:**
A complete `schema.prisma` with `User` (`BILLING_ADMIN`, `ACCOUNT_MANAGER`), `Subscription` (exact `Decimal(12, 2)` price, `archivedAt`), `SubscriptionCollaborator` (composite PK join table), `Invoice` (`DRAFT`, `ISSUED`, `PAID`, `VOID`, `alertDismissedAt`), `CreditNote`, and an append-only `InvoiceEvent` audit trail, plus the `20261130094734_init` migration applied to Neon PostgreSQL.

**What I noted / verified:**
The IDE's Prisma extension showed a warning on `url = env("DATABASE_URL")` because the extension targets Prisma 7+, while the project uses stable Prisma `6.19.3` where `url` in `schema.prisma` is required. Verified `prisma migrate dev` and `prisma generate` both succeeded cleanly.
