import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArchiveRestore, Pencil, Plus, Users } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import type { Subscription } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SubscriptionFormDialog } from '@/components/SubscriptionFormDialog';

type StatusFilter = 'all' | 'active' | 'archived';

export function SubscriptionsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'BILLING_ADMIN';

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ subscriptions: Subscription[] }>(
        `/api/subscriptions?status=${statusFilter}`
      );
      setSubscriptions(res.subscriptions);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load subscriptions'
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchSubscriptions();
  }, [fetchSubscriptions]);

  async function handleToggleArchive(sub: Subscription) {
    try {
      const endpoint = sub.archivedAt
        ? `/api/subscriptions/${sub.id}/restore`
        : `/api/subscriptions/${sub.id}/archive`;
      await api.post(endpoint);
      await fetchSubscriptions();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to update subscription status'
      );
    }
  }

  function openCreate() {
    setEditingSub(null);
    setDialogOpen(true);
  }

  function openEdit(sub: Subscription) {
    setEditingSub(sub);
    setDialogOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Subscriptions</h2>
          <p className="text-muted-foreground text-sm">
            {isAdmin
              ? 'Manage all customer subscriptions, owners, and collaborators.'
              : 'Subscriptions you own or collaborate on.'}
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2 self-start">
          <Plus className="h-4 w-4" />
          New Subscription
        </Button>
      </div>

      <div className="flex items-center gap-2">
        {(['active', 'archived', 'all'] as const).map((tab) => (
          <Button
            key={tab}
            variant={statusFilter === tab ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter(tab)}
            className="capitalize"
          >
            {tab}
          </Button>
        ))}
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-3">
          {error}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {loading
              ? 'Loading...'
              : `${subscriptions.length} subscription${subscriptions.length === 1 ? '' : 's'}`}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!loading && subscriptions.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No subscriptions found for this filter.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Collaborators</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((sub) => (
                  <TableRow key={sub.id}>
                    <TableCell>
                      <Link
                        to={`/subscriptions/${sub.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {sub.customerName}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {sub.billingEmail}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{sub.planName}</div>
                      <div className="text-xs text-muted-foreground capitalize">
                        {sub.billingCycle.toLowerCase()}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono">
                      ${Number(sub.price).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">{sub.owner.name}</div>
                      {user?.id === sub.ownerId && (
                        <span className="text-xs text-muted-foreground">
                          Owner
                        </span>
                      )}
                      {sub.collaborators.some((c) => c.userId === user?.id) && (
                        <span className="text-xs text-primary font-medium">
                          Collaborator
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Users className="h-3.5 w-3.5" />
                        <span>{sub.collaborators.length}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={sub.archivedAt ? 'secondary' : 'default'}
                      >
                        {sub.archivedAt ? 'Archived' : 'Active'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(sub)}
                          title="Edit subscription"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleArchive(sub)}
                            title={
                              sub.archivedAt
                                ? 'Restore subscription'
                                : 'Archive subscription'
                            }
                          >
                            {sub.archivedAt ? (
                              <ArchiveRestore className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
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

      <SubscriptionFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        subscription={editingSub}
        onSaved={() => fetchSubscriptions()}
      />
    </div>
  );
}
