import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import type { InvoiceStatus } from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface EditableInvoice {
  id: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  dueDate: string;
  status: InvoiceStatus;
}

interface InvoiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscriptionId: string;
  defaultPrice?: string;
  invoice?: EditableInvoice | null;
  onSaved: () => void;
}

export function InvoiceFormDialog({
  open,
  onOpenChange,
  subscriptionId,
  defaultPrice,
  invoice,
  onSaved,
}: InvoiceFormDialogProps) {
  const isEditing = Boolean(invoice);
  const isIssued = invoice?.status === 'ISSUED';

  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (invoice) {
      setPeriodStart(invoice.periodStart.slice(0, 10));
      setPeriodEnd(invoice.periodEnd.slice(0, 10));
      setAmount(Number(invoice.amount).toFixed(2));
      setDueDate(invoice.dueDate.slice(0, 10));
    } else {
      const now = new Date();
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
      const due = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15));
      setPeriodStart(start.toISOString().slice(0, 10));
      setPeriodEnd(end.toISOString().slice(0, 10));
      setAmount(defaultPrice ? Number(defaultPrice).toFixed(2) : '');
      setDueDate(due.toISOString().slice(0, 10));
    }
  }, [open, invoice, defaultPrice]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (isEditing && invoice) {
        const payload = isIssued
          ? { dueDate }
          : { periodStart, periodEnd, amount, dueDate };
        await api.patch(`/api/invoices/${invoice.id}`, payload);
      } else {
        await api.post('/api/invoices', {
          subscriptionId,
          periodStart,
          periodEnd,
          amount,
          dueDate,
        });
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to save invoice'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? isIssued
                ? 'Update Due Date'
                : 'Edit Draft Invoice'
              : 'New Draft Invoice'}
          </DialogTitle>
          <DialogDescription>
            {isIssued
              ? 'Period and amount are locked because this invoice is Issued. You can still update the due date until it is Paid.'
              : 'Specify the billing period, exact amount, and due date.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="periodStart">Period Start</Label>
              <Input
                id="periodStart"
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                disabled={isIssued}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="periodEnd">Period End</Label>
              <Input
                id="periodEnd"
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                disabled={isIssued}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount (USD)</Label>
              <Input
                id="amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="199.00"
                pattern="^\d+(\.\d{1,2})?$"
                disabled={isIssued}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dueDate">Due Date</Label>
              <Input
                id="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 text-destructive text-sm px-3 py-2">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Draft'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
