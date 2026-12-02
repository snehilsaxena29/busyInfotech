# Plan

**Target timeline:** 2-day sprint (~12 hours total, ~6 hours/day) to complete all 10 core goals, deploy to free-tier hosting, and finalize documentation.

## How the work is split across 2 days

### Day 1 (~6 hours) - Foundation, Auth, Subscriptions & Core Invoicing
- **Session 1.1: Project Setup & Schema** *(~1.5 hrs est.)*
  - Monorepo scaffold (`app/server` + `app/client`), Tailwind + `shadcn/ui`, full PostgreSQL Prisma schema, initial Neon migration.
- **Session 1.2: Auth & Roles (Goal 1)** *(~1.5 hrs est.)*
  - Register/login endpoints, bcrypt password hashing, JWT middleware, server-side role/ownership guards, login UI & auth context.
- **Session 1.3: Subscriptions & Collaborators (Goals 2 & 5)** *(~1.5 hrs est.)*
  - Subscription CRUD, archive/restore, collaborator add/remove (admin-only), "my subscriptions" scoped list, frontend views.
- **Session 1.4: Invoices, Lifecycle & Audit Trail (Goals 3, 4 & 9)** *(~1.5 hrs est. - core)*
  - Invoice CRUD, `Draft → Issued → Paid` / `Void` state machine, credit notes, append-only `InvoiceEvent` timeline.

### Day 2 (~6 hours) - Search, Bulk Ops, Dashboard, Alerts & Deployment
- **Session 2.1: Finish Invoice UI + Server-Side Search (Goals 3, 4, 6 & 9)** *(~1.5 hrs est.)*
  - Invoice detail/timeline UI, cross-subscription invoice list with server-side search, filters, sorting, and pagination.
- **Session 2.2: Bulk Invoice Generation & CSV Export (Goal 7)** *(~1 hr est.)*
  - Bulk-generate current-period invoices with per-subscription report (generated/skipped/failed) + receivables CSV download.
- **Session 2.3: Dashboard & Overdue Alerts (Goals 8 & 10)** *(~1.5 hrs est.)*
  - Headline metrics, status/plan breakdowns, 8-week revenue chart, overdue alert list + nav badge with dismiss/reappear on `dueDate` change.
- **Session 2.4: Seed Data, Deployment & Docs** *(~2 hrs est.)*
  - Realistic demo seed script, deploy (Neon + Render + Vercel), end-to-end verification, finalize `docs/` and `SUBMISSION.md`.

## Build order and why
1. **Schema first**: Modeling all 6 tables upfront prevents painful mid-sprint migrations.
2. **Auth & RBAC second**: Every subsequent endpoint depends on knowing the caller's role and subscription access.
3. **Subscriptions & Collaborators before Invoices**: Invoices belong to subscriptions and inherit access rules from ownership/collaboration.
4. **Invoices + Lifecycle + Audit Trail together**: `InvoiceEvent` must record creation and every state transition from day one rather than being retrofitted.
5. **Search, Bulk Generation, Dashboard & Alerts last**: These are read/aggregation/batch layers over existing subscription and invoice data.

## Estimated vs Actual
| Phase | Estimated | Actual | Notes |
|---|---|---|---|
| Phase 1: Setup & Schema | ~1.5 hrs | ~0.5 hrs | Set up the project folders, database tables, and demo seed data (`seed.ts`). |
| Phase 2: Auth & Roles | ~1.5 hrs | ~0.5 hrs | Sign up, sign in, login checks, role permissions, and login screen. |
| Phase 3: Subscriptions & Collaborators | ~1.5 hrs | ~0.5 hrs | Create/edit/archive subscriptions, add/remove collaborators, and show each manager's own + shared subscriptions. |
| Phase 4: Invoices, Lifecycle & Timeline | ~2.0 hrs | ~0.75 hrs | Create/edit invoices, status rules (`Draft → Issued → Paid` / `Void`), credit notes, and uneditable activity history. |
| Phase 5: Search, Filter, Sort, Paginate | ~1.0 hr | ~0.5 hrs | Server-side invoice search, status/overdue/owner filters, sortable columns, and pagination. |
| Phase 6: Bulk Generation & CSV | ~1.0 hr | ~0.75 hrs | Admin-only bulk invoice generator with per-subscription report, receivables CSV export, and voice/manual theme toggle. |
| Phase 7: Dashboard & Overdue Alerts | ~1.5 hrs | ~1.0 hr | Dashboard KPIs, status/plan breakdowns, 8-week Recharts bar chart, and Overdue Alerts (nav badge, dismiss, reappear on `dueDate` change). |
| Phase 8: Seed, Deploy & Docs | ~2.0 hrs | *Pending* | |

## What we cut when running short
- All **Stretch Ideas** (usage-based add-ons, mid-cycle proration, customer portal, reminder emails, multi-currency, tax, trial periods) are explicitly out of scope for the 2-day window unless all 10 core goals are complete and verified.
