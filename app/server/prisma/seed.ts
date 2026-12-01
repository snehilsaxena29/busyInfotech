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
  if (existingCount === 0) {
    // Initial 4 subscriptions + 5 invoices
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
  }

  // Additional rich dummy dataset (idempotent by customerName) for pagination, search, bulk-generate, and charts
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  const daysFromNow = (n: number) =>
    new Date(Date.now() + n * 24 * 60 * 60 * 1000);

  const extraSeeds = [
    {
      customerName: 'Cobalt Analytics',
      billingEmail: 'billing@cobaltanalytics.dev',
      planName: 'Enterprise',
      billingCycle: 'MONTHLY' as const,
      price: '899.00',
      startDate: new Date(Date.UTC(y, m - 4, 1)),
      ownerId: alex.id,
      collaborators: [sam.id],
      invoices: [
        { offsetMonths: -2, status: 'PAID' as const, paidDaysAgo: 35, dueDaysOffset: -30 },
        { offsetMonths: -1, status: 'PAID' as const, paidDaysAgo: 8, dueDaysOffset: -5 },
      ],
    },
    {
      customerName: 'Vertex Cloudworks',
      billingEmail: 'ap@vertexcloud.io',
      planName: 'Growth',
      billingCycle: 'MONTHLY' as const,
      price: '349.00',
      startDate: new Date(Date.UTC(y, m - 3, 1)),
      ownerId: sam.id,
      collaborators: [],
      invoices: [
        { offsetMonths: -2, status: 'PAID' as const, paidDaysAgo: 42, dueDaysOffset: -38 },
        { offsetMonths: -1, status: 'ISSUED' as const, dueDaysOffset: -7 }, // overdue
      ],
    },
    {
      customerName: 'Harborview Media',
      billingEmail: 'finance@harborview.tv',
      planName: 'Starter',
      billingCycle: 'MONTHLY' as const,
      price: '129.00',
      startDate: new Date(Date.UTC(y, m - 2, 1)),
      ownerId: alex.id,
      collaborators: [],
      invoices: [
        { offsetMonths: -1, status: 'PAID' as const, paidDaysAgo: 21, dueDaysOffset: -18 },
        { offsetMonths: 0, status: 'ISSUED' as const, dueDaysOffset: 12 },
      ],
    },
    {
      customerName: 'Redwood Security',
      billingEmail: 'payables@redwoodsec.com',
      planName: 'Enterprise',
      billingCycle: 'ANNUAL' as const,
      price: '3600.00',
      startDate: new Date(Date.UTC(y, m - 5, 1)),
      ownerId: sam.id,
      collaborators: [alex.id],
      invoices: [
        { offsetMonths: -1, status: 'PAID' as const, paidDaysAgo: 15, dueDaysOffset: -12 },
      ],
    },
    {
      customerName: 'Lumen BioLabs',
      billingEmail: 'accounts@lumenbio.org',
      planName: 'Growth',
      billingCycle: 'MONTHLY' as const,
      price: '299.00',
      startDate: new Date(Date.UTC(y, m - 2, 1)),
      ownerId: alex.id,
      collaborators: [sam.id],
      invoices: [
        { offsetMonths: -1, status: 'ISSUED' as const, dueDaysOffset: -2 }, // overdue
      ],
    },
    {
      customerName: 'Summit Freight',
      billingEmail: 'billing@summitfreight.com',
      planName: 'Starter',
      billingCycle: 'MONTHLY' as const,
      price: '99.00',
      startDate: new Date(Date.UTC(y, m - 1, 1)),
      ownerId: sam.id,
      collaborators: [],
      invoices: [
        { offsetMonths: -1, status: 'DRAFT' as const, dueDaysOffset: 5 },
      ],
    },
  ];

  for (const seed of extraSeeds) {
    const exists = await prisma.subscription.findFirst({
      where: { customerName: seed.customerName },
      select: { id: true },
    });
    if (exists) continue;

    const sub = await prisma.subscription.create({
      data: {
        customerName: seed.customerName,
        billingEmail: seed.billingEmail,
        planName: seed.planName,
        billingCycle: seed.billingCycle,
        price: new Prisma.Decimal(seed.price),
        startDate: seed.startDate,
        ownerId: seed.ownerId,
        collaborators:
          seed.collaborators.length > 0
            ? { create: seed.collaborators.map((userId) => ({ userId })) }
            : undefined,
      },
    });

    for (const invSpec of seed.invoices) {
      const pStart = new Date(Date.UTC(y, m + invSpec.offsetMonths, 1));
      const pEnd = new Date(Date.UTC(y, m + invSpec.offsetMonths + 1, 0));
      const dueDate =
        invSpec.dueDaysOffset < 0
          ? daysAgo(Math.abs(invSpec.dueDaysOffset))
          : daysFromNow(invSpec.dueDaysOffset);

      const inv = await prisma.invoice.create({
        data: {
          subscriptionId: sub.id,
          periodStart: pStart,
          periodEnd: pEnd,
          amount: new Prisma.Decimal(seed.price),
          dueDate,
          status: invSpec.status,
          issuedAt:
            invSpec.status === 'ISSUED' || invSpec.status === 'PAID'
              ? daysAgo(20)
              : null,
          paidAt:
            invSpec.status === 'PAID' && invSpec.paidDaysAgo
              ? daysAgo(invSpec.paidDaysAgo)
              : null,
          createdById: seed.ownerId,
        },
      });

      const events: Prisma.InvoiceEventCreateManyInput[] = [
        {
          invoiceId: inv.id,
          type: 'CREATED',
          newStatus: 'DRAFT',
          amount: new Prisma.Decimal(seed.price),
          note: 'Draft invoice created',
          actorId: seed.ownerId,
          createdAt: daysAgo(22),
        },
      ];

      if (invSpec.status === 'ISSUED' || invSpec.status === 'PAID') {
        events.push({
          invoiceId: inv.id,
          type: 'STATUS_CHANGED',
          oldStatus: 'DRAFT',
          newStatus: 'ISSUED',
          note: 'Invoice issued; billing period and amount are now locked',
          actorId: admin.id,
          createdAt: daysAgo(20),
        });
      }

      if (invSpec.status === 'PAID' && invSpec.paidDaysAgo) {
        events.push({
          invoiceId: inv.id,
          type: 'STATUS_CHANGED',
          oldStatus: 'ISSUED',
          newStatus: 'PAID',
          note: 'Invoice marked as Paid',
          actorId: admin.id,
          createdAt: daysAgo(invSpec.paidDaysAgo),
        });
      }

      await prisma.invoiceEvent.createMany({ data: events });
    }
  }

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
