# Submission

Fill this in and commit it. This is the first file we open.

## Links

- **GitHub repository:** https://github.com/snehilsaxena29/busyInfotech
- **Live application:** https://busy-infotech-sable.vercel.app/

## Notes for the reviewer

- The Express backend runs on **Render's free tier**, which sleeps after 15 minutes of inactivity. The **first request (such as signing in) may take 30-60 seconds** while the server wakes up.
- The login page includes **Demo Admin** and **Demo Manager** quick-fill buttons so you can test both roles right away.
- The database is pre-seeded with 10 subscriptions (active and archived) and 14 invoices across `Draft`, `Issued`, `Overdue`, `Paid` (with a credit note), and `Void` states.

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Billing Admin | admin@billing.demo | Password123! |
| Account Manager | alex@billing.demo | Password123! |
| Account Manager | sam@billing.demo | Password123! |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts | Fast to build clean forms, tables, and the 8-week revenue chart with strong type safety. |
| Backend | Express, TypeScript, Prisma ORM, Zod, bcryptjs, JWT | Explicit server-side middleware for auth, role checks, and invoice lifecycle rules. |
| Database | PostgreSQL (Neon) | Exact `Decimal(12, 2)` money types, foreign keys, and reliable relational queries. |
| Hosting | Vercel (frontend) + Render (backend) + Neon (database) | Free-tier friendly; Express runs natively on Render while Vite builds statically on Vercel. |

## Goal checklist

Mark each honestly. Partial is fine - say what is partial.

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Email/password login + register, JWT auth, server-enforced `BILLING_ADMIN` and `ACCOUNT_MANAGER` roles. |
| 2 | Subscriptions | Done | Full CRUD with exact decimal prices, archive/restore preserving invoice history. |
| 3 | Invoices | Done | Belongs to one subscription, editable while `Draft`, `dueDate` editable until `Paid`, listed on subscription detail. |
| 4 | Invoice lifecycle with rules | Done | `Draft -> Issued -> Paid`, `Void` (with required reason) from `Draft`/`Issued`, `CreditNote` only on `Paid`, invalid moves rejected by server. |
| 5 | Collaborators | Done | Admin-only add/remove collaborators; Account Managers see a unified list of owned + collaborated subscriptions. |
| 6 | Finding invoices | Done | Server-side search (customer name/email), filters (status, overdue, owner), sorting (due date, amount, status), and pagination with total match count. |
| 7 | Generating invoices in bulk | Done | Admin-only bulk generation with per-subscription report (generated/skipped/failed) + receivables CSV export. |
| 8 | Dashboard | Done | Headline metrics (issued, collected, receivables, overdue), status & plan breakdowns, and 8-week revenue bar chart. |
| 9 | History you cannot rewrite | Done | Append-only `InvoiceEvent` timeline (creation, status changes, due date edits, credit notes, notes) with no edit/delete endpoints. |
| 10 | Overdue invoice alerts | Done | Alerts page + live nav count badge; admin-only dismiss; clears dismissal if `dueDate` changes so the alert returns if it passes again unpaid. |

## How much time did you actually spend?

About 6.5 hours across 2 days (roughly 4.5 hours on core backend/frontend phases and 2 hours on seed data, UI/theme polish, deployment, and documentation).

## What would you do next, with another 12 hours?

- Replace public self-registration with admin-only user invites (`POST /api/users`) so new staff accounts cannot be self-created without approval.
- Add automated integration tests covering every invoice state transition, role restriction, and alert reappear rule.
- Move dashboard aggregations into PostgreSQL `GROUP BY` / `FILTER` queries and add `pg_trgm` indexes for larger datasets.
- Add automated reminder emails for invoices approaching or past their due date.

## What are you least happy with in this codebase, and why?

1. **Bulk generation concurrency**: `bulkGenerateCurrentPeriodInvoices` checks for an existing non-void invoice in application code before inserting rather than using a PostgreSQL partial unique index, so simultaneous clicks by two admins could theoretically create a duplicate draft.
2. **In-memory dashboard aggregation**: `dashboardService.ts` fetches the viewer's accessible invoices in one query and aggregates in memory with `Prisma.Decimal`. It's fast for hundreds of customers, but would need to be rewritten as SQL aggregates at 100x scale.
3. **No automated test suite yet**: Verification was done through TypeScript builds, API script checks, and manual end-to-end testing rather than a committed test suite.
