import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2 } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useAlerts } from '@/context/AlertsContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function daysOverdue(dueDateIso: string): number {
  const todayMs = Date.parse(new Date().toISOString().slice(0, 10));
  const dueMs = Date.parse(dueDateIso.slice(0, 10));
  return Math.max(1, Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24)));
}

export function AlertsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'BILLING_ADMIN';
  const { alerts, loading, dismissAlert } = useAlerts();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDismiss(invoiceId: string) {
    setBusyId(invoiceId);
    setError(null);
    try {
      await dismissAlert(invoiceId);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to dismiss alert'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Overdue Alerts</h2>
          <p className="text-muted-foreground text-sm">
            Issued invoices past their due date that have not been paid or dismissed. If a dismissed invoice&apos;s due date changes and passes again while unpaid, the alert returns.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-3">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            {loading
              ? 'Loading alerts...'
              : `${alerts.length} active overdue alert${alerts.length === 1 ? '' : 's'}`}
          </CardTitle>
          <CardDescription>
            {isAdmin
              ? 'Dismissing an alert hides it until the due date changes and passes again.'
              : 'Contact a Billing Admin to dismiss alerts or mark invoices as Paid.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!loading && alerts.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 text-primary" />
              <p>No active overdue invoice alerts.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Overdue</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {alerts.map((alert) => (
                  <TableRow key={alert.id}>
                    <TableCell>
                      <Link
                        to={`/subscriptions/${alert.subscriptionId}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {alert.subscription.customerName}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {alert.subscription.billingEmail}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {alert.subscription.owner.name}
                    </TableCell>
                    <TableCell className="text-sm">
                      {alert.periodStart.slice(0, 10)} →{' '}
                      {alert.periodEnd.slice(0, 10)}
                    </TableCell>
                    <TableCell className="font-mono font-medium">
                      ${Number(alert.amount).toFixed(2)}
                    </TableCell>
                    <TableCell>{alert.dueDate.slice(0, 10)}</TableCell>
                    <TableCell>
                      <Badge variant="destructive">
                        {daysOverdue(alert.dueDate)}d overdue
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/invoices/${alert.id}`}
                          className="text-sm text-primary hover:underline"
                        >
                          Open Invoice
                        </Link>
                        {isAdmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyId === alert.id}
                            onClick={() => handleDismiss(alert.id)}
                            className="gap-1"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {busyId === alert.id ? 'Dismissing...' : 'Dismiss'}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
