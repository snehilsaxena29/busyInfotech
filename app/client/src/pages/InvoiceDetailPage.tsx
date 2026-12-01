import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  FilePlus2,
  MessageSquarePlus,
  Pencil,
  Send,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { InvoiceDetail, InvoiceEvent } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { useAlerts } from '@/context/AlertsContext';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { InvoiceFormDialog } from '@/components/InvoiceFormDialog';
import { InvoiceStatusBadge } from '@/components/InvoiceStatusBadge';

function formatEventTitle(ev: InvoiceEvent): string {
  switch (ev.type) {
    case 'CREATED':
      return 'Invoice Created';
    case 'STATUS_CHANGED':
      return `Status: ${ev.oldStatus} → ${ev.newStatus}`;
    case 'DUE_DATE_CHANGED':
      return 'Due Date Updated';
    case 'CREDIT_NOTE_ISSUED':
      return `Credit Note Issued ($${Number(ev.amount || 0).toFixed(2)})`;
    case 'NOTE_ADDED':
      return 'Note Added';
  }
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { refreshAlerts } = useAlerts();
  const isAdmin = user?.role === 'BILLING_ADMIN';

  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [creditOpen, setCreditOpen] = useState(false);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');
  const [noteText, setNoteText] = useState('');

  const fetchInvoice = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ invoice: InvoiceDetail }>(
        `/api/invoices/${id}`
      );
      setInvoice(res.invoice);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load invoice'
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchInvoice();
  }, [fetchInvoice]);

  async function runAction(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await Promise.all([fetchInvoice(), refreshAlerts()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidSubmit(e: FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    await runAction(async () => {
      await api.post(`/api/invoices/${invoice.id}/void`, {
        reason: voidReason,
      });
      setVoidOpen(false);
      setVoidReason('');
    });
  }

  async function handleCreditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    await runAction(async () => {
      await api.post(`/api/invoices/${invoice.id}/credit-notes`, {
        amount: creditAmount,
        reason: creditReason,
      });
      setCreditOpen(false);
      setCreditAmount('');
      setCreditReason('');
    });
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!invoice || !noteText.trim()) return;
    await runAction(async () => {
      await api.post(`/api/invoices/${invoice.id}/notes`, {
        note: noteText.trim(),
      });
      setNoteText('');
    });
  }

  if (loading) {
    return (
      <div className="text-sm text-muted-foreground py-8">
        Loading invoice...
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="space-y-4">
        <Link
          to="/subscriptions"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Subscriptions
        </Link>
        <div className="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-3">
          {error || 'Invoice not found'}
        </div>
      </div>
    );
  }

  const canEdit = invoice.status === 'DRAFT' || invoice.status === 'ISSUED';
  const totalCredited = invoice.creditNotes.reduce(
    (sum, cn) => sum + Number(cn.amount),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <Link
          to={`/subscriptions/${invoice.subscriptionId}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground w-fit"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {invoice.subscription.customerName}
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-2xl font-bold tracking-tight">
              Invoice - {invoice.subscription.customerName}
            </h2>
            <InvoiceStatusBadge
              status={invoice.status}
              isOverdue={invoice.isOverdue}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={busy}
                onClick={() => setEditOpen(true)}
              >
                <Pencil className="h-4 w-4" />
                {invoice.status === 'DRAFT' ? 'Edit Draft' : 'Change Due Date'}
              </Button>
            )}

            {isAdmin && invoice.status === 'DRAFT' && (
              <Button
                size="sm"
                className="gap-1.5"
                disabled={busy}
                onClick={() =>
                  runAction(() => api.post(`/api/invoices/${invoice.id}/issue`))
                }
              >
                <Send className="h-4 w-4" />
                Issue Invoice
              </Button>
            )}

            {isAdmin && invoice.status === 'ISSUED' && (
              <Button
                size="sm"
                className="gap-1.5"
                disabled={busy}
                onClick={() =>
                  runAction(() => api.post(`/api/invoices/${invoice.id}/pay`))
                }
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Paid
              </Button>
            )}

            {isAdmin &&
              (invoice.status === 'DRAFT' || invoice.status === 'ISSUED') && (
                <Button
                  variant="destructive"
                  size="sm"
                  className="gap-1.5"
                  disabled={busy}
                  onClick={() => setVoidOpen(true)}
                >
                  <Ban className="h-4 w-4" />
                  Void
                </Button>
              )}

            {isAdmin && invoice.status === 'PAID' && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={busy}
                onClick={() => setCreditOpen(true)}
              >
                <FilePlus2 className="h-4 w-4" />
                Issue Credit Note
              </Button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-3">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Invoice Details</CardTitle>
            <CardDescription>
              {invoice.status === 'PAID'
                ? 'This invoice is Paid and immutable. Corrections must be issued as credit notes.'
                : invoice.status === 'ISSUED'
                  ? 'Issued invoices lock billing period and amount; only the due date can be adjusted.'
                  : invoice.status === 'VOID'
                    ? `Voided: ${invoice.voidReason || 'No reason provided'}`
                    : 'Draft invoices can be edited freely before issuing.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-muted-foreground">Customer</div>
              <div className="font-medium">
                {invoice.subscription.customerName}
              </div>
              <div className="text-xs text-muted-foreground">
                {invoice.subscription.billingEmail}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Plan</div>
              <div className="font-medium">
                {invoice.subscription.planName} (
                {invoice.subscription.billingCycle})
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Billing Period</div>
              <div className="font-medium">
                {invoice.periodStart.slice(0, 10)} →{' '}
                {invoice.periodEnd.slice(0, 10)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Due Date</div>
              <div className="font-medium">{invoice.dueDate.slice(0, 10)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Amount</div>
              <div className="font-mono text-base font-semibold">
                ${Number(invoice.amount).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Created By</div>
              <div className="font-medium">{invoice.createdBy.name}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Credit Notes ({invoice.creditNotes.length})
            </CardTitle>
            <CardDescription>
              Total credited: ${totalCredited.toFixed(2)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {invoice.creditNotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No credit notes issued against this invoice.
              </p>
            ) : (
              <ul className="space-y-3">
                {invoice.creditNotes.map((cn) => (
                  <li
                    key={cn.id}
                    className="rounded-md border p-3 text-sm space-y-1"
                  >
                    <div className="flex items-center justify-between font-medium">
                      <span className="font-mono">
                        -${Number(cn.amount).toFixed(2)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {cn.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{cn.reason}</p>
                    <div className="text-xs text-muted-foreground">
                      Issued by {cn.issuedBy.name}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Immutable Timeline</CardTitle>
          <CardDescription>
            Append-only audit history of creation, status changes, due date edits, credit notes, and notes. Entries cannot be edited or deleted.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <ol className="space-y-4 border-l-2 border-muted pl-4">
            {invoice.events.map((ev) => (
              <li key={ev.id} className="relative space-y-1 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    {formatEventTitle(ev)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
                {ev.note && (
                  <p className="text-muted-foreground">{ev.note}</p>
                )}
                <div className="text-xs text-muted-foreground">
                  By {ev.actor.name} ({ev.actor.role === 'BILLING_ADMIN' ? 'Billing Admin' : 'Account Manager'})
                </div>
              </li>
            ))}
          </ol>

          <form onSubmit={handleAddNote} className="flex gap-2 pt-2 border-t">
            <Input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add an immutable note to this invoice timeline..."
              disabled={busy}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={busy || !noteText.trim()}
              className="gap-1.5 shrink-0"
            >
              <MessageSquarePlus className="h-4 w-4" />
              Add Note
            </Button>
          </form>
        </CardContent>
      </Card>

      <InvoiceFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        subscriptionId={invoice.subscriptionId}
        invoice={invoice}
        onSaved={() => Promise.all([fetchInvoice(), refreshAlerts()])}
      />

      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Void Invoice</DialogTitle>
            <DialogDescription>
              Provide a required reason for voiding this invoice. This action is recorded in the immutable timeline.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleVoidSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="voidReason">Reason</Label>
              <Input
                id="voidReason"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Customer cancelled prior to billing period"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setVoidOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                Confirm Void
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={creditOpen} onOpenChange={setCreditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Issue Credit Note</DialogTitle>
            <DialogDescription>
              Create a standalone credit note against this Paid invoice without altering the original invoice.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="creditAmount">Credit Amount (USD)</Label>
              <Input
                id="creditAmount"
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
                placeholder="50.00"
                pattern="^\d+(\.\d{1,2})?$"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="creditReason">Reason</Label>
              <Input
                id="creditReason"
                value={creditReason}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder="Billing overcharge adjustment"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Issue Credit Note
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
