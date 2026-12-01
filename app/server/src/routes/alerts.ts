import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { isInvoiceOverdue } from '../services/invoiceService.js';

export const alertsRouter = Router();

alertsRouter.use(requireAuth);

alertsRouter.get('/', async (req, res, next) => {
  try {
    const user = req.user!;
    const todayUtcStart = new Date(new Date().toISOString().slice(0, 10));

    const where: Prisma.InvoiceWhereInput = {
      status: 'ISSUED',
      dueDate: { lt: todayUtcStart },
      alertDismissedAt: null,
      ...(user.role !== 'BILLING_ADMIN' && {
        subscription: {
          OR: [
            { ownerId: user.id },
            { collaborators: { some: { userId: user.id } } },
          ],
        },
      }),
    };

    const alerts = await prisma.invoice.findMany({
      where,
      orderBy: { dueDate: 'asc' },
      select: {
        id: true,
        subscriptionId: true,
        periodStart: true,
        periodEnd: true,
        amount: true,
        dueDate: true,
        status: true,
        subscription: {
          select: {
            id: true,
            customerName: true,
            billingEmail: true,
            planName: true,
            owner: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    res.json({
      count: alerts.length,
      alerts,
    });
  } catch (err) {
    next(err);
  }
});

alertsRouter.post(
  '/:invoiceId/dismiss',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const invoiceId = req.params.invoiceId as string;
      const invoice = await prisma.invoice.findUnique({
        where: { id: invoiceId },
        select: { id: true, status: true, dueDate: true, alertDismissedAt: true },
      });

      if (!invoice) {
        throw new AppError(404, 'Invoice not found');
      }

      if (!isInvoiceOverdue(invoice)) {
        throw new AppError(
          400,
          'Only overdue Issued invoices can have their alert dismissed'
        );
      }

      await prisma.invoice.update({
        where: { id: invoiceId },
        data: { alertDismissedAt: new Date() },
      });

      res.json({ dismissed: true, invoiceId });
    } catch (err) {
      next(err);
    }
  }
);
