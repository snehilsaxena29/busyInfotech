# Decisions

Log the decisions that actually shaped this codebase - the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed - say what changed your mind. It can be any entry
below, not necessarily the last one; add a **Later reversed:** line to whichever one it is.

## Decision 1

- **Chose:** Separate Express + TypeScript REST API (`app/server`) and Vite + React + TypeScript SPA (`app/client`) in an npm-workspaces monorepo, with Prisma + PostgreSQL.
- **Rejected:** Next.js full-stack monolith (App Router + Server Actions / API routes).
- **Why:** The assignment emphasizes clear server-side enforcement of RBAC and invoice lifecycle rules. Keeping Express as a dedicated API server makes middleware boundaries (`requireAuth`, `requireRole`, `requireSubscriptionAccess`) explicit and easy to reason about, and maps cleanly to separate free-tier hosting (Render for API, Vercel for static frontend, Neon for PostgreSQL).

## Decision 2

- **Chose:** No caching layer (query PostgreSQL directly via Prisma).
- **Rejected:** Adding Redis or an in-memory application cache.
- **Why:** Target scale is a few hundred business customers and a small internal billing team. Properly indexed PostgreSQL queries execute in single-digit milliseconds at this scale, and skipping caching avoids stale-read bugs on financial state (invoice statuses, overdue counts, receivables) as well as extra infrastructure/deployment complexity within a tight 2-day timeline.

## Decision 3

- **Chose:** Two separate permission checks: a role check (`requireRole`) for admin-only actions, plus a subscription check (`assertSubscriptionAccess`) that verifies whether a manager owns or collaborates on a specific subscription. We also put the login check (`requireAuth`) at the top of each router.
- **Rejected:** Repeating ownership `if` checks inside every route, or only checking the user's role without checking which subscription they are touching.
- **Why:** Checking only a user's role cannot tell us whether an Account Manager is allowed to edit a specific customer's subscription. Keeping these two checks separate makes the code easier to reuse and read, and putting the login check at the top of the router ensures every route is protected by default.

## Decision 4

- **Chose:** Exact decimal numbers (`Decimal(12, 2)`) for money, and an `archivedAt` date instead of deleting subscriptions.
- **Rejected:** Regular floating-point numbers for money, or deleting cancelled subscriptions from the database.
- **Why:** Regular decimal numbers in JavaScript can have tiny rounding errors in totals, so exact decimals keep billing amounts accurate. Using an `archivedAt` date instead of deleting keeps all past invoices intact and lets admins restore a subscription later.

## Decision 5

- **Chose:** Saving every invoice change and credit note in its own uneditable history table (`InvoiceEvent` and `CreditNote`) inside the same database transaction as the invoice update.
- **Rejected:** Storing history in a plain text/JSON field on the invoice, or letting admins edit paid invoices directly.
- **Why:** Paid invoices must never be altered, and the activity timeline cannot be edited or deleted by anyone. Saving the invoice change and its history entry together in one transaction guarantees they never get out of sync.

## Decision 6

- **Chose:** Checking for existing non-void invoices in application code before creating each bulk-generated invoice, rather than adding a database-level unique index or locking the table.
- **Rejected:** Adding a PostgreSQL partial unique index (`WHERE status != 'VOID'`) or running bulk generation with `Serializable` transaction locking.
- **Why:** Prisma does not support partial unique indexes directly in `schema.prisma` (requiring raw SQL migrations that can conflict with future schema changes), a strict unique index would also block Account Managers from manually creating a second invoice for the same period, and heavy transaction locking slows down other invoice writes. Because bulk generation is an infrequent, admin-only action by a small team, the low risk of two admins clicking the button at the exact same millisecond is an acceptable trade-off.

## Decision 7

- **Chose:** Loading the viewer's accessible invoices in a single database query and computing the dashboard totals, breakdowns, and 8-week chart in one loop using `Prisma.Decimal`.
- **Rejected:** Running 6 or more separate `COUNT`/`SUM`/`GROUP BY` database queries on every dashboard load.
- **Why:** For a few hundred customers, one database query + a single in-memory loop is simpler, avoids multiple round-trips to the remote database, and keeps exact decimal math. At 100x more data, we would replace this with SQL `GROUP BY` and conditional `SUM` queries in PostgreSQL.

## Decision 8

- **Chose:** Deferring `prisma/seed.ts` until the final deployment phase so we could focus on core APIs and UI first.
- **Rejected:** Writing and running a seed script in Phase 1 before any routes or UI existed.
- **Why:** In Phase 1 there were no pages to view the seeded data, so building a full seed script upfront felt premature.
- **Later reversed:** After finishing Phase 5 (Collaborators), we reversed this and created `seed.ts` immediately (and expanded it in Phase 7 to 10 subscriptions and 14 invoices) because testing pagination, role-scoping, overdue alerts, and charts manually without realistic multi-user data was slowing us down.
