import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import {
  assertSubscriptionAccess,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';

export const subscriptionsRouter = Router();

subscriptionsRouter.use(requireAuth);

const decimalPriceSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) > 0, {
    message: 'Price must be a positive decimal amount with up to 2 decimal places',
  });

const createSubscriptionSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required').max(150),
  billingEmail: z.string().trim().email('Valid billing email is required'),
  planName: z.string().trim().min(1, 'Plan name is required').max(100),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']),
  price: decimalPriceSchema,
  startDate: z.string().refine((s) => !Number.isNaN(Date.parse(s)), {
    message: 'Valid start date is required',
  }),
  ownerId: z.string().uuid('Valid ownerId is required').optional(),
});

const updateSubscriptionSchema = createSubscriptionSchema.partial();

const collaboratorSchema = z.object({
  userId: z.string().uuid('Valid userId is required'),
});

const subscriptionInclude = {
  owner: {
    select: { id: true, name: true, email: true, role: true },
  },
  collaborators: {
    include: {
      user: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
  _count: {
    select: { invoices: true },
  },
};

subscriptionsRouter.get('/', async (req, res, next) => {
  try {
    const user = req.user!;
    const status = req.query.status as string | undefined;

    const where: Prisma.SubscriptionWhereInput = {};

    if (user.role !== 'BILLING_ADMIN') {
      where.OR = [
        { ownerId: user.id },
        { collaborators: { some: { userId: user.id } } },
      ];
    }

    if (status === 'active') {
      where.archivedAt = null;
    } else if (status === 'archived') {
      where.archivedAt = { not: null };
    }

    const subscriptions = await prisma.subscription.findMany({
      where,
      include: subscriptionInclude,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ subscriptions });
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.get('/:id', async (req, res, next) => {
  try {
    const user = req.user!;
    const id = req.params.id as string;

    await assertSubscriptionAccess(user, id);

    const subscription = await prisma.subscription.findUnique({
      where: { id },
      include: {
        ...subscriptionInclude,
        invoices: {
          orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
          include: {
            createdBy: {
              select: { id: true, name: true, email: true },
            },
            _count: {
              select: { creditNotes: true, events: true },
            },
          },
        },
      },
    });

    res.json({ subscription });
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.post('/', async (req, res, next) => {
  try {
    const user = req.user!;
    const data = createSubscriptionSchema.parse(req.body);

    let ownerId = user.id;
    if (data.ownerId && data.ownerId !== user.id) {
      if (user.role !== 'BILLING_ADMIN') {
        throw new AppError(
          403,
          'Only billing admins can assign a subscription to another owner'
        );
      }
      const ownerExists = await prisma.user.findUnique({
        where: { id: data.ownerId },
        select: { id: true },
      });
      if (!ownerExists) {
        throw new AppError(404, 'Selected owning account manager not found');
      }
      ownerId = data.ownerId;
    }

    const subscription = await prisma.subscription.create({
      data: {
        customerName: data.customerName,
        billingEmail: data.billingEmail,
        planName: data.planName,
        billingCycle: data.billingCycle,
        price: new Prisma.Decimal(data.price),
        startDate: new Date(data.startDate),
        ownerId,
      },
      include: subscriptionInclude,
    });

    res.status(201).json({ subscription });
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.patch('/:id', async (req, res, next) => {
  try {
    const user = req.user!;
    const id = req.params.id as string;

    await assertSubscriptionAccess(user, id);
    const data = updateSubscriptionSchema.parse(req.body);

    if (data.ownerId !== undefined && user.role !== 'BILLING_ADMIN') {
      throw new AppError(
        403,
        'Only billing admins can reassign subscription ownership'
      );
    }

    if (data.ownerId !== undefined) {
      const ownerExists = await prisma.user.findUnique({
        where: { id: data.ownerId },
        select: { id: true },
      });
      if (!ownerExists) {
        throw new AppError(404, 'Selected owning account manager not found');
      }
    }

    const subscription = await prisma.subscription.update({
      where: { id },
      data: {
        ...(data.customerName !== undefined && { customerName: data.customerName }),
        ...(data.billingEmail !== undefined && { billingEmail: data.billingEmail }),
        ...(data.planName !== undefined && { planName: data.planName }),
        ...(data.billingCycle !== undefined && { billingCycle: data.billingCycle }),
        ...(data.price !== undefined && { price: new Prisma.Decimal(data.price) }),
        ...(data.startDate !== undefined && { startDate: new Date(data.startDate) }),
        ...(data.ownerId !== undefined && { ownerId: data.ownerId }),
      },
      include: subscriptionInclude,
    });

    res.json({ subscription });
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.post(
  '/:id/archive',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      const existing = await prisma.subscription.findUnique({
        where: { id },
        select: { id: true, archivedAt: true },
      });

      if (!existing) {
        throw new AppError(404, 'Subscription not found');
      }
      if (existing.archivedAt) {
        throw new AppError(400, 'Subscription is already archived');
      }

      const subscription = await prisma.subscription.update({
        where: { id },
        data: { archivedAt: new Date() },
        include: subscriptionInclude,
      });

      res.json({ subscription });
    } catch (err) {
      next(err);
    }
  }
);

subscriptionsRouter.post(
  '/:id/restore',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      const existing = await prisma.subscription.findUnique({
        where: { id },
        select: { id: true, archivedAt: true },
      });

      if (!existing) {
        throw new AppError(404, 'Subscription not found');
      }
      if (!existing.archivedAt) {
        throw new AppError(400, 'Subscription is not archived');
      }

      const subscription = await prisma.subscription.update({
        where: { id },
        data: { archivedAt: null },
        include: subscriptionInclude,
      });

      res.json({ subscription });
    } catch (err) {
      next(err);
    }
  }
);

subscriptionsRouter.post(
  '/:id/collaborators',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      const { userId } = collaboratorSchema.parse(req.body);

      const subscription = await prisma.subscription.findUnique({
        where: { id },
        select: { id: true, ownerId: true },
      });
      if (!subscription) {
        throw new AppError(404, 'Subscription not found');
      }

      if (subscription.ownerId === userId) {
        throw new AppError(
          400,
          'This user is already the owning account manager'
        );
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!targetUser) {
        throw new AppError(404, 'User not found');
      }

      const existing = await prisma.subscriptionCollaborator.findUnique({
        where: {
          subscriptionId_userId: { subscriptionId: id, userId },
        },
      });
      if (existing) {
        throw new AppError(409, 'User is already a collaborator on this subscription');
      }

      await prisma.subscriptionCollaborator.create({
        data: { subscriptionId: id, userId },
      });

      const updated = await prisma.subscription.findUnique({
        where: { id },
        include: subscriptionInclude,
      });

      res.status(201).json({ subscription: updated });
    } catch (err) {
      next(err);
    }
  }
);

subscriptionsRouter.delete(
  '/:id/collaborators/:userId',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      const userId = req.params.userId as string;

      const existing = await prisma.subscriptionCollaborator.findUnique({
        where: {
          subscriptionId_userId: { subscriptionId: id, userId },
        },
      });
      if (!existing) {
        throw new AppError(404, 'Collaborator not found on this subscription');
      }

      await prisma.subscriptionCollaborator.delete({
        where: {
          subscriptionId_userId: { subscriptionId: id, userId },
        },
      });

      const updated = await prisma.subscription.findUnique({
        where: { id },
        include: subscriptionInclude,
      });

      res.json({ subscription: updated });
    } catch (err) {
      next(err);
    }
  }
);
