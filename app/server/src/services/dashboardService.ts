import { Prisma, type InvoiceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import type { AuthUser } from '../middleware/auth.js';

const ALL_STATUSES: InvoiceStatus[] = ['DRAFT', 'ISSUED', 'PAID', 'VOID'];

function getStartOfMonthUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function getMondayUtc(date: Date): Date {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export async function getDashboardData(user: AuthUser) {
  const now = new Date();
  const startOfMonth = getStartOfMonthUtc(now);
  const todayUtcStart = new Date(now.toISOString().slice(0, 10));

  const scopeWhere: Prisma.InvoiceWhereInput =
    user.role === 'BILLING_ADMIN'
      ? {}
      : {
          subscription: {
            OR: [
              { ownerId: user.id },
              { collaborators: { some: { userId: user.id } } },
            ],
          },
        };

  const invoices = await prisma.invoice.findMany({
    where: scopeWhere,
    select: {
      id: true,
      amount: true,
      status: true,
      dueDate: true,
      issuedAt: true,
      paidAt: true,
      subscription: {
        select: { planName: true },
      },
    },
  });

  let issuedThisMonthCount = 0;
  let issuedThisMonthAmount = new Prisma.Decimal(0);
  let revenueCollectedThisMonth = new Prisma.Decimal(0);
  let receivablesCount = 0;
  let receivablesAmount = new Prisma.Decimal(0);
  let overdueCount = 0;
  let overdueAmount = new Prisma.Decimal(0);

  const statusMap = new Map<
    InvoiceStatus,
    { count: number; totalAmount: Prisma.Decimal }
  >();
  for (const s of ALL_STATUSES) {
    statusMap.set(s, { count: 0, totalAmount: new Prisma.Decimal(0) });
  }

  const planMap = new Map<
    string,
    { count: number; totalAmount: Prisma.Decimal }
  >();

  // Prepare 8 weekly buckets (oldest -> current week)
  const currentWeekMonday = getMondayUtc(now);
  const weeks: Array<{
    start: Date;
    end: Date;
    weekStart: string;
    label: string;
    revenue: Prisma.Decimal;
  }> = [];

  for (let i = 7; i >= 0; i--) {
    const start = new Date(currentWeekMonday);
    start.setUTCDate(start.getUTCDate() - i * 7);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    weeks.push({
      start,
      end,
      weekStart: start.toISOString().slice(0, 10),
      label: formatShortDate(start),
      revenue: new Prisma.Decimal(0),
    });
  }

  for (const inv of invoices) {
    if (inv.issuedAt && inv.issuedAt >= startOfMonth) {
      issuedThisMonthCount += 1;
      issuedThisMonthAmount = issuedThisMonthAmount.plus(inv.amount);
    }

    if (inv.status === 'PAID' && inv.paidAt && inv.paidAt >= startOfMonth) {
      revenueCollectedThisMonth = revenueCollectedThisMonth.plus(inv.amount);
    }

    if (inv.status === 'ISSUED') {
      receivablesCount += 1;
      receivablesAmount = receivablesAmount.plus(inv.amount);

      if (inv.dueDate < todayUtcStart) {
        overdueCount += 1;
        overdueAmount = overdueAmount.plus(inv.amount);
      }
    }

    const statusEntry = statusMap.get(inv.status)!;
    statusEntry.count += 1;
    statusEntry.totalAmount = statusEntry.totalAmount.plus(inv.amount);

    const planName = inv.subscription.planName;
    const planEntry = planMap.get(planName) ?? {
      count: 0,
      totalAmount: new Prisma.Decimal(0),
    };
    planEntry.count += 1;
    planEntry.totalAmount = planEntry.totalAmount.plus(inv.amount);
    planMap.set(planName, planEntry);

    if (inv.status === 'PAID' && inv.paidAt) {
      for (const bucket of weeks) {
        if (inv.paidAt >= bucket.start && inv.paidAt < bucket.end) {
          bucket.revenue = bucket.revenue.plus(inv.amount);
          break;
        }
      }
    }
  }

  return {
    headlines: {
      issuedThisMonthCount,
      issuedThisMonthAmount: issuedThisMonthAmount.toFixed(2),
      revenueCollectedThisMonth: revenueCollectedThisMonth.toFixed(2),
      receivablesCount,
      receivablesAmount: receivablesAmount.toFixed(2),
      overdueCount,
      overdueAmount: overdueAmount.toFixed(2),
    },
    byStatus: ALL_STATUSES.map((status) => {
      const entry = statusMap.get(status)!;
      return {
        status,
        count: entry.count,
        totalAmount: entry.totalAmount.toFixed(2),
      };
    }),
    byPlan: Array.from(planMap.entries())
      .map(([planName, entry]) => ({
        planName,
        count: entry.count,
        totalAmount: entry.totalAmount.toFixed(2),
      }))
      .sort((a, b) => Number(b.totalAmount) - Number(a.totalAmount)),
    weeklyRevenue: weeks.map((w) => ({
      weekStart: w.weekStart,
      label: w.label,
      revenue: Number(w.revenue.toFixed(2)),
    })),
  };
}
