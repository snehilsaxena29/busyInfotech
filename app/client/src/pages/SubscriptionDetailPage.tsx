import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Pencil,
  Plus,
  UserPlus,
  X,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { SubscriptionDetail, User } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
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
import { SubscriptionFormDialog } from '@/components/SubscriptionFormDialog';
import { InvoiceFormDialog } from '@/components/InvoiceFormDialog';
import { InvoiceStatusBadge } from '@/components/InvoiceStatusBadge';

export function SubscriptionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isAdmin = user?.role === 'BILLING_ADMIN';

  const [subscription, setSubscription] = useState<SubscriptionDetail | null>(
    null
  );
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [collabBusy, setCollabBusy] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ subscription: SubscriptionDetail }>(
        `/api/subscriptions/${id}`
      );
      setSubscription(res.subscription);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load subscription'
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
    if (isAdmin) {
      api
        .get<{ users: User[] }>('/api/users')
        .then((res) => setAllUsers(res.users))
        .catch(() => setAllUsers([]));
    }
  }, [fetchDetail, isAdmin]);

  async function handleToggleArchive() {
    if (!subscription) return;
    setError(null);
    try {
      const endpoint = subscription.archivedAt
        ? `/api/subscriptions/${subscription.id}/restore`
        : `/api/subscriptions/${subscription.id}/archive`;
      await api.post(endpoint);
      await fetchDetail();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to update archive status'
      );
    }
  }

  async function handleAddCollaborator(e: FormEvent) {
    e.preventDefault();
    if (!subscription || !selectedUserId) return;
    setCollabBusy(true);
    setError(null);
    try {
      await api.post(`/api/subscriptions/${subscription.id}/collaborators`, {
        userId: selectedUserId,
      });
      setSelectedUserId('');
      await fetchDetail();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to add collaborator'
      );
    } finally {
      setCollabBusy(false);
    }
  }

  async function handleRemoveCollaborator(userId: string) {
    if (!subscription) return;
    setCollabBusy(true);
    setError(null);
    try {
      await api.delete(
        `/api/subscriptions/${subscription.id}/collaborators/${userId}`
      );
      await fetchDetail();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to remove collaborator'
      );
    } finally {
      setCollabBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="text-sm text-muted-foreground py-8">
        Loading subscription...
      </div>
    );
  }

  if (!subscription) {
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
          {error || 'Subscription not found'}
        </div>
      </div>
    );
  }

  const collaboratorIds = new Set(
    subscription.collaborators.map((c) => c.userId)
  );
  const availableUsers = allUsers.filter(
    (u) => u.id !== subscription.ownerId && !collaboratorIds.has(u.id)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <Link
          to="/subscriptions"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground w-fit"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Subscriptions
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight">
              {subscription.customerName}
            </h2>
            <Badge
              variant={subscription.archivedAt ? 'secondary' : 'default'}
            >
              {subscription.archivedAt ? 'Archived' : 'Active'}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={handleToggleArchive}
              >
                {subscription.archivedAt ? (
                  <>
                    <ArchiveRestore className="h-4 w-4" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    Archive
                  </>
                )}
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
            <CardTitle>Subscription Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-muted-foreground">Billing Email</div>
              <div className="font-medium">{subscription.billingEmail}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Plan</div>
              <div className="font-medium">
                {subscription.planName} ({subscription.billingCycle})
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Price</div>
              <div className="font-mono font-medium">
                ${Number(subscription.price).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Start Date</div>
              <div className="font-medium">
                {subscription.startDate.slice(0, 10)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Owning Account Manager</div>
              <div className="font-medium">
                {subscription.owner.name} ({subscription.owner.email})
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Collaborators</CardTitle>
            <CardDescription>
              Account managers who can also edit this subscription and create invoices.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {subscription.collaborators.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No collaborators added yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {subscription.collaborators.map((c) => (
                  <li
                    key={c.userId}
                    className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{c.user.name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {c.user.email}
                      </div>
                    </div>
                    {isAdmin && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={collabBusy}
                        onClick={() => handleRemoveCollaborator(c.userId)}
                        title="Remove collaborator"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {isAdmin && (
              <form onSubmit={handleAddCollaborator} className="flex gap-2">
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="flex h-9 flex-1 rounded-md border border-input bg-background px-2 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Select user to add...</option>
                  {availableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role === 'BILLING_ADMIN' ? 'Admin' : 'AM'})
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!selectedUserId || collabBusy}
                  className="gap-1"
                >
                  <UserPlus className="h-4 w-4" />
                  Add
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Invoices ({subscription.invoices.length})</CardTitle>
            <CardDescription>
              All invoices recorded for this subscription.
            </CardDescription>
          </div>
          {!subscription.archivedAt && (
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => setInvoiceDialogOpen(true)}
            >
              <Plus className="h-4 w-4" />
              New Invoice
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {subscription.invoices.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No invoices yet for this subscription.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscription.invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell>
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {inv.periodStart.slice(0, 10)} →{' '}
                        {inv.periodEnd.slice(0, 10)}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono">
                      ${Number(inv.amount).toFixed(2)}
                    </TableCell>
                    <TableCell>{inv.dueDate.slice(0, 10)}</TableCell>
                    <TableCell>
                      <InvoiceStatusBadge
                        status={inv.status}
                        dueDate={inv.dueDate}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={`/invoices/${inv.id}`}
                        className="text-sm text-primary hover:underline"
                      >
                        Open
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <SubscriptionFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        subscription={subscription}
        onSaved={() => fetchDetail()}
      />

      <InvoiceFormDialog
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        subscriptionId={subscription.id}
        defaultPrice={subscription.price}
        onSaved={() => fetchDetail()}
      />
    </div>
  );
}
