# Schema

## Tables and columns

### `User`
- `id`: `String` (UUID, PK)
- `email`: `String` (Unique)
- `passwordHash`: `String`
- `name`: `String`
- `role`: `Role` enum (`BILLING_ADMIN` | `ACCOUNT_MANAGER`, default `ACCOUNT_MANAGER`)
- `createdAt`, `updatedAt`: `DateTime`

### `Subscription`
- `id`: `String` (UUID, PK)
- `customerName`: `String`
- `billingEmail`: `String`
- `planName`: `String`
- `billingCycle`: `BillingCycle` enum (`MONTHLY` | `ANNUAL`)
- `price`: `Decimal(12, 2)`
- `startDate`: `Date`
- `archivedAt`: `DateTime?` (nullable; `NULL` = active, timestamp = archived)
- `ownerId`: `String` (FK → `User.id`)
- `createdAt`, `updatedAt`: `DateTime`

### `SubscriptionCollaborator`
- `subscriptionId`: `String` (FK → `Subscription.id`, `ON DELETE CASCADE`)
- `userId`: `String` (FK → `User.id`, `ON DELETE CASCADE`)
- `createdAt`: `DateTime`
- Composite PK: `(subscriptionId, userId)`

### `Invoice`
- `id`: `String` (UUID, PK)
- `subscriptionId`: `String` (FK → `Subscription.id`)
- `periodStart`: `Date`
- `periodEnd`: `Date`
- `amount`: `Decimal(12, 2)`
- `dueDate`: `Date`
- `status`: `InvoiceStatus` enum (`DRAFT` | `ISSUED` | `PAID` | `VOID`, default `DRAFT`)
- `issuedAt`, `paidAt`, `voidedAt`: `DateTime?`
- `voidReason`: `String?`
- `alertDismissedAt`: `DateTime?` (cleared when `dueDate` changes so overdue alerts reappear if still unpaid)
- `createdById`: `String` (FK → `User.id`)
- `createdAt`, `updatedAt`: `DateTime`

### `CreditNote`
- `id`: `String` (UUID, PK)
- `invoiceId`: `String` (FK → `Invoice.id`)
- `amount`: `Decimal(12, 2)`
- `reason`: `String`
- `issuedById`: `String` (FK → `User.id`)
- `createdAt`: `DateTime` (immutable; no `updatedAt`)

### `InvoiceEvent`
- `id`: `String` (UUID, PK)
- `invoiceId`: `String` (FK → `Invoice.id`)
- `type`: `InvoiceEventType` enum (`CREATED` | `STATUS_CHANGED` | `DUE_DATE_CHANGED` | `CREDIT_NOTE_ISSUED` | `NOTE_ADDED`)
- `oldStatus`, `newStatus`: `InvoiceStatus?`
- `note`: `String?`
- `amount`: `Decimal(12, 2)?`
- `creditNoteId`: `String?` (FK → `CreditNote.id`)
- `actorId`: `String` (FK → `User.id`)
- `createdAt`: `DateTime` (append-only; no `updatedAt`)

## Relationships (One-to-Many vs Many-to-Many)
- **One-to-Many**:
  - `User` (owner) → `Subscription`
  - `Subscription` → `Invoice`
  - `User` (creator) → `Invoice`
  - `Invoice` → `CreditNote`
  - `User` (issuer) → `CreditNote`
  - `Invoice` → `InvoiceEvent`
  - `User` (actor) → `InvoiceEvent`
- **Many-to-Many**:
  - `Subscription` ↔ `User` (collaborators) via `SubscriptionCollaborator`

## Database-enforced vs Application-enforced constraints
- **Database-enforced**:
  - Primary keys, foreign keys, `NOT NULL` constraints, unique `User.email`, enum types, composite PK `(subscriptionId, userId)` preventing duplicate collaborator entries, and `Decimal(12, 2)` precision for monetary values.
- **Application-enforced**:
  - Invoice lifecycle state transitions (`DRAFT → ISSUED → PAID`, `VOID` only from `DRAFT`/`ISSUED`, immutability of `PAID` invoices), role and ownership/collaborator authorization checks, clearing `alertDismissedAt` on `dueDate` updates, and append-only protection on `InvoiceEvent` / `CreditNote` (no update/delete routes exposed).
  - *Why*: Business rules evolve and require clear, contextual HTTP error messages explaining *why* a move was rejected, which is cleaner and more maintainable in TypeScript services than database triggers.

## What was deliberately denormalised
- **`Invoice.amount`**: Copied from `Subscription.price` (or explicitly entered) onto the invoice rather than joined dynamically from the subscription, so future subscription price edits do not retroactively alter historical or draft invoices.
- **`InvoiceEvent.oldStatus` / `newStatus` / `amount`**: Stored directly on each event row so the timeline remains a self-contained, immutable snapshot of what happened at that moment.

## What would break first at 100x the data
- **Text search (`customerName`, `billingEmail`)**: Standard B-tree indexes do not accelerate `ILIKE '%term%'` substring queries; at 100x scale this would require PostgreSQL `pg_trgm` GIN indexes or full-text search.
- **Dashboard aggregations & bulk generation**: Scanning all `Invoice` rows for 8-week revenue charts or checking per-subscription period overlap sequentially would slow down without composite indexes on `(status, paidAt)` / `(status, dueDate)` and batched/set-based SQL queries.
