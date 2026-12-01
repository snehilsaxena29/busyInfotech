import { Prisma, type InvoiceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { assertSubscriptionAccess, type AuthUser } from '../middleware/auth.js';

export function isInvoiceOverdue(invoice: {
  status: InvoiceStatus;
  dueDate: Date;
}): boolean {
  if (invoice.status !== 'ISSUED') return false;
  const todayUtc = new Date().toISOString().slice(0, 10);
  const dueUtc = invoice.dueDate.toISOString().slice(0, 10);
  return dueUtc < todayUtc;
}

export interface ListInvoicesParams {
  search?: string;
  status?: InvoiceStatus;
  overdue?: boolean;
  ownerId?: string;
  sortBy: 'dueDate' | 'amount' | 'status';
  sortOrder: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export async function listInvoices(user: AuthUser, params: ListInvoicesParams) {
  const todayUtcStart = new Date(new Date().toISOString().slice(0, 10));

  const andConditions: Prisma.InvoiceWhereInput[] = [];

  if (user.role !== 'BILLING_ADMIN') {
    andConditions.push({
      subscription: {
        OR: [
          { ownerId: user.id },
          { collaborators: { some: { userId: user.id } } },
        ],
      },
    });
  }

  if (params.search) {
    andConditions.push({
      subscription: {
        OR: [
          { customerName: { contains: params.search, mode: 'insensitive' } },
          { billingEmail: { contains: params.search, mode: 'insensitive' } },
        ],
      },
    });
  }

  if (params.status) {
    andConditions.push({ status: params.status });
  }

  if (params.overdue === true) {
    andConditions.push({
      status: 'ISSUED',
      dueDate: { lt: todayUtcStart },
    });
  } else if (params.overdue === false) {
    andConditions.push({
      NOT: {
        status: 'ISSUED',
        dueDate: { lt: todayUtcStart },
      },
    });
  }

  if (params.ownerId) {
    andConditions.push({
      subscription: { ownerId: params.ownerId },
    });
  }

  const where: Prisma.InvoiceWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};

  const orderBy: Prisma.InvoiceOrderByWithRelationInput[] = [
    { [params.sortBy]: params.sortOrder },
    { createdAt: 'desc' },
  ];

  const skip = (params.page - 1) * params.pageSize;

  const [rows, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      orderBy,
      skip,
      take: params.pageSize,
      include: {
        subscription: {
          select: {
            id: true,
            customerName: true,
            billingEmail: true,
            planName: true,
            billingCycle: true,
            ownerId: true,
            owner: { select: { id: true, name: true, email: true } },
          },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    invoices: rows.map((inv) => ({
      ...inv,
      isOverdue: isInvoiceOverdue(inv),
    })),
    pagination: {
      page: params.page,
      pageSize: params.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    },
  };
}

export async function getInvoiceWithAccess(user: AuthUser, invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      subscription: {
        include: {
          owner: { select: { id: true, name: true, email: true } },
        },
      },
      createdBy: { select: { id: true, name: true, email: true } },
      creditNotes: {
        include: {
          issuedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
      events: {
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
          creditNote: true,
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!invoice) {
    throw new AppError(404, 'Invoice not found');
  }

  await assertSubscriptionAccess(user, invoice.subscriptionId);
  return invoice;
}

export async function createInvoice(
  user: AuthUser,
  input: {
    subscriptionId: string;
    periodStart: string;
    periodEnd: string;
    amount: string;
    dueDate: string;
  }
) {
  await assertSubscriptionAccess(user, input.subscriptionId);

  const subscription = await prisma.subscription.findUnique({
    where: { id: input.subscriptionId },
    select: { id: true, archivedAt: true },
  });

  if (!subscription) {
    throw new AppError(404, 'Subscription not found');
  }
  if (subscription.archivedAt) {
    throw new AppError(
      400,
      'Cannot create an invoice for an archived subscription'
    );
  }

  const periodStart = new Date(input.periodStart);
  const periodEnd = new Date(input.periodEnd);
  const dueDate = new Date(input.dueDate);

  if (periodEnd < periodStart) {
    throw new AppError(
      400,
      'Billing period end date cannot be earlier than start date'
    );
  }

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.create({
      data: {
        subscriptionId: input.subscriptionId,
        periodStart,
        periodEnd,
        amount: new Prisma.Decimal(input.amount),
        dueDate,
        status: 'DRAFT',
        createdById: user.id,
      },
    });

    await tx.invoiceEvent.create({
      data: {
        invoiceId: invoice.id,
        type: 'CREATED',
        newStatus: 'DRAFT',
        amount: invoice.amount,
        note: `Draft invoice created for ${input.periodStart} to ${input.periodEnd}`,
        actorId: user.id,
      },
    });

    return invoice;
  });
}

export async function updateInvoice(
  user: AuthUser,
  invoiceId: string,
  input: {
    periodStart?: string;
    periodEnd?: string;
    amount?: string;
    dueDate?: string;
  }
) {
  const existing = await prisma.invoice.findUnique({
    where: { id: invoiceId },
  });

  if (!existing) {
    throw new AppError(404, 'Invoice not found');
  }

  await assertSubscriptionAccess(user, existing.subscriptionId);

  if (existing.status === 'PAID') {
    throw new AppError(
      400,
      'Paid invoices are immutable and cannot be edited. Issue a credit note instead.'
    );
  }

  if (existing.status === 'VOID') {
    throw new AppError(400, 'Voided invoices cannot be edited.');
  }

  const wantsLockedFieldChange =
    input.periodStart !== undefined ||
    input.periodEnd !== undefined ||
    input.amount !== undefined;

  if (existing.status === 'ISSUED' && wantsLockedFieldChange) {
    throw new AppError(
      400,
      'Cannot edit billing period or amount once an invoice is Issued. Only the due date can be changed until Paid.'
    );
  }

  const nextPeriodStart = input.periodStart
    ? new Date(input.periodStart)
    : existing.periodStart;
  const nextPeriodEnd = input.periodEnd
    ? new Date(input.periodEnd)
    : existing.periodEnd;

  if (nextPeriodEnd < nextPeriodStart) {
    throw new AppError(
      400,
      'Billing period end date cannot be earlier than start date'
    );
  }

  const nextDueDate = input.dueDate ? new Date(input.dueDate) : existing.dueDate;
  const dueDateChanged =
    input.dueDate !== undefined &&
    nextDueDate.toISOString().slice(0, 10) !==
      existing.dueDate.toISOString().slice(0, 10);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        ...(input.periodStart !== undefined && { periodStart: nextPeriodStart }),
        ...(input.periodEnd !== undefined && { periodEnd: nextPeriodEnd }),
        ...(input.amount !== undefined && {
          amount: new Prisma.Decimal(input.amount),
        }),
        ...(input.dueDate !== undefined && { dueDate: nextDueDate }),
        // Goal 10: if dueDate changes, clear dismissed alert so it can reappear if it passes again
        ...(dueDateChanged && { alertDismissedAt: null }),
      },
    });

    if (dueDateChanged) {
      await tx.invoiceEvent.create({
        data: {
          invoiceId: invoiceId,
          type: 'DUE_DATE_CHANGED',
          note: `Due date changed from ${existing.dueDate.toISOString().slice(0, 10)} to ${nextDueDate.toISOString().slice(0, 10)}`,
          actorId: user.id,
        },
      });
    }

    return updated;
  });
}

export async function issueInvoice(user: AuthUser, invoiceId: string) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new AppError(404, 'Invoice not found');
  }

  if (existing.status !== 'DRAFT') {
    throw new AppError(
      400,
      `Cannot issue invoice: current status is ${existing.status} (only Draft invoices can be issued)`
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'ISSUED',
        issuedAt: new Date(),
      },
    });

    await tx.invoiceEvent.create({
      data: {
        invoiceId,
        type: 'STATUS_CHANGED',
        oldStatus: 'DRAFT',
        newStatus: 'ISSUED',
        note: 'Invoice issued; billing period and amount are now locked',
        actorId: user.id,
      },
    });

    return updated;
  });
}

export async function markInvoicePaid(user: AuthUser, invoiceId: string) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new AppError(404, 'Invoice not found');
  }

  if (existing.status !== 'ISSUED') {
    throw new AppError(
      400,
      `Cannot mark invoice as Paid: current status is ${existing.status} (only Issued invoices can be marked Paid)`
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'PAID',
        paidAt: new Date(),
      },
    });

    await tx.invoiceEvent.create({
      data: {
        invoiceId,
        type: 'STATUS_CHANGED',
        oldStatus: 'ISSUED',
        newStatus: 'PAID',
        note: 'Invoice marked as Paid',
        actorId: user.id,
      },
    });

    return updated;
  });
}

export async function voidInvoice(
  user: AuthUser,
  invoiceId: string,
  reason: string
) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new AppError(404, 'Invoice not found');
  }

  if (existing.status === 'PAID') {
    throw new AppError(
      400,
      'Cannot void a Paid invoice. Paid invoices are immutable — issue a credit note instead.'
    );
  }

  if (existing.status === 'VOID') {
    throw new AppError(400, 'Invoice is already Void.');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'VOID',
        voidedAt: new Date(),
        voidReason: reason,
      },
    });

    await tx.invoiceEvent.create({
      data: {
        invoiceId,
        type: 'STATUS_CHANGED',
        oldStatus: existing.status,
        newStatus: 'VOID',
        note: `Voided: ${reason}`,
        actorId: user.id,
      },
    });

    return updated;
  });
}

export async function createCreditNote(
  user: AuthUser,
  invoiceId: string,
  input: { amount: string; reason: string }
) {
  const existing = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new AppError(404, 'Invoice not found');
  }

  if (existing.status !== 'PAID') {
    throw new AppError(
      400,
      `Cannot issue credit note: invoice status is ${existing.status}. Credit notes can only be issued against Paid invoices.`
    );
  }

  return prisma.$transaction(async (tx) => {
    const creditNote = await tx.creditNote.create({
      data: {
        invoiceId,
        amount: new Prisma.Decimal(input.amount),
        reason: input.reason,
        issuedById: user.id,
      },
    });

    await tx.invoiceEvent.create({
      data: {
        invoiceId,
        type: 'CREDIT_NOTE_ISSUED',
        amount: creditNote.amount,
        note: input.reason,
        creditNoteId: creditNote.id,
        actorId: user.id,
      },
    });

    return creditNote;
  });
}

export async function addInvoiceNote(
  user: AuthUser,
  invoiceId: string,
  note: string
) {
  const existing = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, subscriptionId: true },
  });

  if (!existing) {
    throw new AppError(404, 'Invoice not found');
  }

  await assertSubscriptionAccess(user, existing.subscriptionId);

  return prisma.invoiceEvent.create({
    data: {
      invoiceId,
      type: 'NOTE_ADDED',
      note,
      actorId: user.id,
    },
    include: {
      actor: { select: { id: true, name: true, email: true, role: true } },
    },
  });
}

export interface BulkGenerateItemResult {
  subscriptionId: string;
  customerName: string;
  planName: string;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  status: 'generated' | 'skipped' | 'failed';
  invoiceId?: string;
  reason?: string;
}

function getCurrentPeriodForCycle(cycle: 'MONTHLY' | 'ANNUAL') {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  if (cycle === 'ANNUAL') {
    const periodStart = new Date(Date.UTC(y, 0, 1));
    const periodEnd = new Date(Date.UTC(y, 11, 31));
    const dueDate = new Date(Date.UTC(y, 0, 15));
    return { periodStart, periodEnd, dueDate };
  }

  const periodStart = new Date(Date.UTC(y, m, 1));
  const periodEnd = new Date(Date.UTC(y, m + 1, 0));
  const dueDate = new Date(Date.UTC(y, m, 15));
  return { periodStart, periodEnd, dueDate };
}

export async function bulkGenerateCurrentPeriodInvoices(user: AuthUser) {
  const activeSubscriptions = await prisma.subscription.findMany({
    where: { archivedAt: null },
    orderBy: { customerName: 'asc' },
  });

  const results: BulkGenerateItemResult[] = [];

  for (const sub of activeSubscriptions) {
    try {
      const { periodStart, periodEnd, dueDate } = getCurrentPeriodForCycle(
        sub.billingCycle
      );

      if (sub.startDate > periodEnd) {
        results.push({
          subscriptionId: sub.id,
          customerName: sub.customerName,
          planName: sub.planName,
          billingCycle: sub.billingCycle,
          status: 'skipped',
          reason: 'Subscription start date is after the current period',
        });
        continue;
      }

      const existing = await prisma.invoice.findFirst({
        where: {
          subscriptionId: sub.id,
          periodStart,
          periodEnd,
          status: { not: 'VOID' },
        },
        select: { id: true },
      });

      if (existing) {
        results.push({
          subscriptionId: sub.id,
          customerName: sub.customerName,
          planName: sub.planName,
          billingCycle: sub.billingCycle,
          status: 'skipped',
          invoiceId: existing.id,
          reason: 'Invoice already exists for this billing period',
        });
        continue;
      }

      const created = await prisma.$transaction(async (tx) => {
        const inv = await tx.invoice.create({
          data: {
            subscriptionId: sub.id,
            periodStart,
            periodEnd,
            amount: sub.price,
            dueDate,
            status: 'DRAFT',
            createdById: user.id,
          },
        });

        await tx.invoiceEvent.create({
          data: {
            invoiceId: inv.id,
            type: 'CREATED',
            newStatus: 'DRAFT',
            amount: inv.amount,
            note: `Bulk-generated draft invoice for ${periodStart.toISOString().slice(0, 10)} to ${periodEnd.toISOString().slice(0, 10)}`,
            actorId: user.id,
          },
        });

        return inv;
      });

      results.push({
        subscriptionId: sub.id,
        customerName: sub.customerName,
        planName: sub.planName,
        billingCycle: sub.billingCycle,
        status: 'generated',
        invoiceId: created.id,
      });
    } catch (err) {
      results.push({
        subscriptionId: sub.id,
        customerName: sub.customerName,
        planName: sub.planName,
        billingCycle: sub.billingCycle,
        status: 'failed',
        reason: err instanceof Error ? err.message : 'Unexpected error',
      });
    }
  }

  return {
    summary: {
      total: results.length,
      generated: results.filter((r) => r.status === 'generated').length,
      skipped: results.filter((r) => r.status === 'skipped').length,
      failed: results.filter((r) => r.status === 'failed').length,
    },
    results,
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export async function exportReceivablesCsv(): Promise<string> {
  const receivables = await prisma.invoice.findMany({
    where: { status: 'ISSUED' },
    orderBy: { dueDate: 'asc' },
    include: {
      subscription: {
        select: {
          customerName: true,
          billingEmail: true,
          planName: true,
          billingCycle: true,
        },
      },
    },
  });

  const headers = [
    'Invoice ID',
    'Customer Name',
    'Billing Email',
    'Plan',
    'Billing Cycle',
    'Period Start',
    'Period End',
    'Amount',
    'Due Date',
    'Status',
    'Overdue',
  ];

  const rows = receivables.map((inv) => {
    const overdue = isInvoiceOverdue(inv) ? 'Yes' : 'No';
    return [
      inv.id,
      inv.subscription.customerName,
      inv.subscription.billingEmail,
      inv.subscription.planName,
      inv.subscription.billingCycle,
      inv.periodStart.toISOString().slice(0, 10),
      inv.periodEnd.toISOString().slice(0, 10),
      inv.amount.toFixed(2),
      inv.dueDate.toISOString().slice(0, 10),
      inv.status,
      overdue,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}
