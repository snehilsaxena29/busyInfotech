# Decisions

Log the decisions that actually shaped this codebase — the ones where a real alternative existed and
you picked one. At least five entries. For each: what you chose, what you rejected, and why. At least
one entry must be a decision you later reversed — say what changed your mind. It can be any entry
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

- **Chose:**
- **Rejected:**
- **Why:**

## Decision 4

- **Chose:**
- **Rejected:**
- **Why:**

## Decision 5

- **Chose:**
- **Rejected:**
- **Why:**
