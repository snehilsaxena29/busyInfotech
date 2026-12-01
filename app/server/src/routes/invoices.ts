import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  addInvoiceNote,
  bulkGenerateCurrentPeriodInvoices,
  createCreditNote,
  createInvoice,
  exportReceivablesCsv,
  getInvoiceWithAccess,
  isInvoiceOverdue,
  issueInvoice,
  listInvoices,
  markInvoicePaid,
  updateInvoice,
  voidInvoice,
} from '../services/invoiceService.js';

export const invoicesRouter = Router();

invoicesRouter.use(requireAuth);

const decimalAmountSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) > 0, {
    message: 'Amount must be a positive decimal with up to 2 decimal places',
  });

const dateStringSchema = z.string().refine((s) => !Number.isNaN(Date.parse(s)), {
  message: 'Valid date is required',
});

const createInvoiceSchema = z.object({
  subscriptionId: z.string().uuid('Valid subscriptionId is required'),
  periodStart: dateStringSchema,
  periodEnd: dateStringSchema,
  amount: decimalAmountSchema,
  dueDate: dateStringSchema,
});

const updateInvoiceSchema = z.object({
  periodStart: dateStringSchema.optional(),
  periodEnd: dateStringSchema.optional(),
  amount: decimalAmountSchema.optional(),
  dueDate: dateStringSchema.optional(),
});

const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required to void an invoice').max(500),
});

const creditNoteSchema = z.object({
  amount: decimalAmountSchema,
  reason: z.string().trim().min(1, 'A reason is required for a credit note').max(500),
});

const noteSchema = z.object({
  note: z.string().trim().min(1, 'Note cannot be empty').max(1000),
});

const listInvoicesQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(['DRAFT', 'ISSUED', 'PAID', 'VOID']).optional(),
  overdue: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  ownerId: z.string().uuid().optional(),
  sortBy: z.enum(['dueDate', 'amount', 'status']).default('dueDate'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

invoicesRouter.get('/', async (req, res, next) => {
  try {
    const query = listInvoicesQuerySchema.parse(req.query);
    const result = await listInvoices(req.user!, query);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post(
  '/bulk-generate',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const report = await bulkGenerateCurrentPeriodInvoices(req.user!);
      res.json(report);
    } catch (err) {
      next(err);
    }
  }
);

invoicesRouter.get(
  '/export/receivables',
  requireRole('BILLING_ADMIN'),
  async (_req, res, next) => {
    try {
      const csv = await exportReceivablesCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="receivables.csv"'
      );
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

invoicesRouter.get('/:id', async (req, res, next) => {
  try {
    const invoice = await getInvoiceWithAccess(
      req.user!,
      req.params.id as string
    );
    res.json({
      invoice: {
        ...invoice,
        isOverdue: isInvoiceOverdue(invoice),
      },
    });
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post('/', async (req, res, next) => {
  try {
    const data = createInvoiceSchema.parse(req.body);
    const created = await createInvoice(req.user!, data);
    const invoice = await getInvoiceWithAccess(req.user!, created.id);
    res.status(201).json({
      invoice: {
        ...invoice,
        isOverdue: isInvoiceOverdue(invoice),
      },
    });
  } catch (err) {
    next(err);
  }
});

invoicesRouter.patch('/:id', async (req, res, next) => {
  try {
    const data = updateInvoiceSchema.parse(req.body);
    const id = req.params.id as string;
    await updateInvoice(req.user!, id, data);
    const invoice = await getInvoiceWithAccess(req.user!, id);
    res.json({
      invoice: {
        ...invoice,
        isOverdue: isInvoiceOverdue(invoice),
      },
    });
  } catch (err) {
    next(err);
  }
});

invoicesRouter.post(
  '/:id/issue',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      await issueInvoice(req.user!, id);
      const invoice = await getInvoiceWithAccess(req.user!, id);
      res.json({
        invoice: {
          ...invoice,
          isOverdue: isInvoiceOverdue(invoice),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

invoicesRouter.post(
  '/:id/pay',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      await markInvoicePaid(req.user!, id);
      const invoice = await getInvoiceWithAccess(req.user!, id);
      res.json({
        invoice: {
          ...invoice,
          isOverdue: isInvoiceOverdue(invoice),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

invoicesRouter.post(
  '/:id/void',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      const { reason } = voidInvoiceSchema.parse(req.body);
      await voidInvoice(req.user!, id, reason);
      const invoice = await getInvoiceWithAccess(req.user!, id);
      res.json({
        invoice: {
          ...invoice,
          isOverdue: isInvoiceOverdue(invoice),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

invoicesRouter.post(
  '/:id/credit-notes',
  requireRole('BILLING_ADMIN'),
  async (req, res, next) => {
    try {
      const id = req.params.id as string;
      const data = creditNoteSchema.parse(req.body);
      const creditNote = await createCreditNote(req.user!, id, data);
      const invoice = await getInvoiceWithAccess(req.user!, id);
      res.status(201).json({
        creditNote,
        invoice: {
          ...invoice,
          isOverdue: isInvoiceOverdue(invoice),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

invoicesRouter.post('/:id/notes', async (req, res, next) => {
  try {
    const id = req.params.id as string;
    const { note } = noteSchema.parse(req.body);
    const event = await addInvoiceNote(req.user!, id, note);
    const invoice = await getInvoiceWithAccess(req.user!, id);
    res.status(201).json({
      event,
      invoice: {
        ...invoice,
        isOverdue: isInvoiceOverdue(invoice),
      },
    });
  } catch (err) {
    next(err);
  }
});
