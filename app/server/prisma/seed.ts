import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@billing.demo' },
    update: {},
    create: {
      email: 'admin@billing.demo',
      name: 'Priya Sharma',
      passwordHash,
      role: 'BILLING_ADMIN',
    },
  });

  const alex = await prisma.user.upsert({
    where: { email: 'alex@billing.demo' },
    update: {},
    create: {
      email: 'alex@billing.demo',
      name: 'Alex Rivera',
      passwordHash,
      role: 'ACCOUNT_MANAGER',
    },
  });

  const sam = await prisma.user.upsert({
    where: { email: 'sam@billing.demo' },
    update: {},
    create: {
      email: 'sam@billing.demo',
      name: 'Samira Patel',
      passwordHash,
      role: 'ACCOUNT_MANAGER',
    },
  });

  const existingCount = await prisma.subscription.count();
  if (existingCount > 0) {
    console.log('Database already has subscriptions; skipping demo data seed.');
    return;
  }

  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  const daysFromNow = (n: number) =>
    new Date(Date.now() + n * 24 * 60 * 60 * 1000);

  // 1. Active Monthly Subscription (owned by Alex, Sam is collaborator)
  const acme = await prisma.subscription.create({
    data: {
      customerName: 'Acme Robotics',
      billingEmail: 'ap@acmerobotics.io',
      planName: 'Growth',
      billingCycle: 'MONTHLY',
      price: new Prisma.Decimal('299.00'),
      startDate: new Date(Date.UTC(y, m - 3, 1)),
      ownerId: alex.id,
      collaborators: {
        create: [{ userId: sam.id }],
      },
    },
  });

  // 2. Active Annual Subscription (owned by Sam)
  const northstar = await prisma.subscription.create({
    data: {
      customerName: 'Northstar Logistics',
      billingEmail: 'finance@northstar.co',
      planName: 'Enterprise',
      billingCycle: 'ANNUAL',
      price: new Prisma.Decimal('2400.00'),
      startDate: new Date(Date.UTC(y, m - 2, 1)),
      ownerId: sam.id,
      collaborators: {
        create: [{ userId: alex.id }],
      },
    },
  });

  // 3. Active Monthly Subscription (owned by Alex)
  const brightleaf = await prisma.subscription.create({
    data: {
      customerName: 'Brightleaf Health',
      billingEmail: 'billing@brightleaf.org',
      planName: 'Starter',
      billingCycle: 'MONTHLY',
      price: new Prisma.Decimal('99.00'),
      startDate: new Date(Date.UTC(y, m - 1, 1)),
      ownerId: alex.id,
    },
  });

  // 4. Archived Subscription (owned by Sam, keeps historical invoice)
  const legacy = await prisma.subscription.create({
    data: {
      customerName: 'Oldmill Retail',
      billingEmail: 'accounts@oldmill.com',
      planName: 'Starter',
      billingCycle: 'MONTHLY',
      price: new Prisma.Decimal('79.00'),
      startDate: new Date(Date.UTC(y, m - 6, 1)),
      archivedAt: daysAgo(15),
      ownerId: sam.id,
    },
  });

  // Paid invoice with Credit Note (Acme)
  const paidInv = await prisma.invoice.create({
    data: {
      subscriptionId: acme.id,
      periodStart: new Date(Date.UTC(y, m - 1, 1)),
      periodEnd: new Date(Date.UTC(y, m, 0)),
      amount: new Prisma.Decimal('299.00'),
      dueDate: daysAgo(10),
      status: 'PAID',
      issuedAt: daysAgo(25),
      paidAt: daysAgo(12),
      createdById: alex.id,
    },
  });

  const cn = await prisma.creditNote.create({
    data: {
      invoiceId: paidInv.id,
      amount: new Prisma.Decimal('50.00'),
      reason: 'Service uptime SLA credit',
      issuedById: admin.id,
    },
  });

  await prisma.invoiceEvent.createMany({
    data: [
      {
        invoiceId: paidInv.id,
        type: 'CREATED',
        newStatus: 'DRAFT',
        amount: new Prisma.Decimal('299.00'),
        note: 'Draft invoice created',
        actorId: alex.id,
        createdAt: daysAgo(26),
      },
      {
        invoiceId: paidInv.id,
        type: 'STATUS_CHANGED',
        oldStatus: 'DRAFT',
        newStatus: 'ISSUED',
        note: 'Invoice issued; billing period and amount are now locked',
        actorId: admin.id,
        createdAt: daysAgo(25),
      },
      {
        invoiceId: paidInv.id,
        type: 'STATUS_CHANGED',
        oldStatus: 'ISSUED',
        newStatus: 'PAID',
        note: 'Invoice marked as Paid',
        actorId: admin.id,
        createdAt: daysAgo(12),
      },
      {
        invoiceId: paidInv.id,
        type: 'CREDIT_NOTE_ISSUED',
        amount: new Prisma.Decimal('50.00'),
        note: 'Service uptime SLA credit',
        creditNoteId: cn.id,
        actorId: admin.id,
        createdAt: daysAgo(5),
      },
    ],
  });

  // Overdue Issued invoice (Northstar)
  const overdueInv = await prisma.invoice.create({
    data: {
      subscriptionId: northstar.id,
      periodStart: new Date(Date.UTC(y, m - 1, 1)),
      periodEnd: new Date(Date.UTC(y, m, 0)),
      amount: new Prisma.Decimal('2400.00'),
      dueDate: daysAgo(4),
      status: 'ISSUED',
      issuedAt: daysAgo(18),
      createdById: sam.id,
    },
  });

  await prisma.invoiceEvent.createMany({
    data: [
      {
        invoiceId: overdueInv.id,
        type: 'CREATED',
        newStatus: 'DRAFT',
        amount: new Prisma.Decimal('2400.00'),
        note: 'Draft invoice created',
        actorId: sam.id,
        createdAt: daysAgo(19),
      },
      {
        invoiceId: overdueInv.id,
        type: 'STATUS_CHANGED',
        oldStatus: 'DRAFT',
        newStatus: 'ISSUED',
        note: 'Invoice issued; billing period and amount are now locked',
        actorId: admin.id,
        createdAt: daysAgo(18),
      },
    ],
  });

  // Upcoming Issued invoice (Brightleaf)
  const issuedInv = await prisma.invoice.create({
    data: {
      subscriptionId: brightleaf.id,
      periodStart: new Date(Date.UTC(y, m, 1)),
      periodEnd: new Date(Date.UTC(y, m + 1, 0)),
      amount: new Prisma.Decimal('99.00'),
      dueDate: daysFromNow(10),
      status: 'ISSUED',
      issuedAt: daysAgo(2),
      createdById: alex.id,
    },
  });

  await prisma.invoiceEvent.createMany({
    data: [
      {
        invoiceId: issuedInv.id,
        type: 'CREATED',
        newStatus: 'DRAFT',
        amount: new Prisma.Decimal('99.00'),
        note: 'Draft invoice created',
        actorId: alex.id,
        createdAt: daysAgo(3),
      },
      {
        invoiceId: issuedInv.id,
        type: 'STATUS_CHANGED',
        oldStatus: 'DRAFT',
        newStatus: 'ISSUED',
        note: 'Invoice issued; billing period and amount are now locked',
        actorId: admin.id,
        createdAt: daysAgo(2),
      },
    ],
  });

  // Draft invoice (Acme)
  const draftInv = await prisma.invoice.create({
    data: {
      subscriptionId: acme.id,
      periodStart: new Date(Date.UTC(y, m, 1)),
      periodEnd: new Date(Date.UTC(y, m + 1, 0)),
      amount: new Prisma.Decimal('299.00'),
      dueDate: daysFromNow(14),
      status: 'DRAFT',
      createdById: alex.id,
    },
  });

  await prisma.invoiceEvent.create({
    data: {
      invoiceId: draftInv.id,
      type: 'CREATED',
      newStatus: 'DRAFT',
      amount: new Prisma.Decimal('299.00'),
      note: 'Draft invoice created',
      actorId: alex.id,
      createdAt: daysAgo(1),
    },
  });

  // Voided invoice on Archived subscription (Oldmill)
  const voidInv = await prisma.invoice.create({
    data: {
      subscriptionId: legacy.id,
      periodStart: new Date(Date.UTC(y, m - 1, 1)),
      periodEnd: new Date(Date.UTC(y, m, 0)),
      amount: new Prisma.Decimal('79.00'),
      dueDate: daysAgo(5),
      status: 'VOID',
      issuedAt: daysAgo(20),
      voidedAt: daysAgo(15),
      voidReason: 'Customer cancelled before renewal',
      createdById: sam.id,
    },
  });

  await prisma.invoiceEvent.createMany({
    data: [
      {
        invoiceId: voidInv.id,
        type: 'CREATED',
        newStatus: 'DRAFT',
        amount: new Prisma.Decimal('79.00'),
        note: 'Draft invoice created',
        actorId: sam.id,
        createdAt: daysAgo(21),
      },
      {
        invoiceId: voidInv.id,
        type: 'STATUS_CHANGED',
        oldStatus: 'DRAFT',
        newStatus: 'ISSUED',
        note: 'Invoice issued; billing period and amount are now locked',
        actorId: admin.id,
        createdAt: daysAgo(20),
      },
      {
        invoiceId: voidInv.id,
        type: 'STATUS_CHANGED',
        oldStatus: 'ISSUED',
        newStatus: 'VOID',
        note: 'Voided: Customer cancelled before renewal',
        actorId: admin.id,
        createdAt: daysAgo(15),
      },
    ],
  });

  console.log('Seeded demo users, subscriptions, invoices, credit note, and timeline events.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
