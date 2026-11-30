import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import type { BillingCycle, Subscription, User } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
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

interface SubscriptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription?: Subscription | null;
  onSaved: (saved: Subscription) => void;
}

export function SubscriptionFormDialog({
  open,
  onOpenChange,
  subscription,
  onSaved,
}: SubscriptionFormDialogProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'BILLING_ADMIN';
  const isEditing = Boolean(subscription);

  const [customerName, setCustomerName] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [planName, setPlanName] = useState('');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [price, setPrice] = useState('');
  const [startDate, setStartDate] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (subscription) {
      setCustomerName(subscription.customerName);
      setBillingEmail(subscription.billingEmail);
      setPlanName(subscription.planName);
      setBillingCycle(subscription.billingCycle);
      setPrice(Number(subscription.price).toFixed(2));
      setStartDate(subscription.startDate.slice(0, 10));
      setOwnerId(subscription.ownerId);
    } else {
      setCustomerName('');
      setBillingEmail('');
      setPlanName('');
      setBillingCycle('MONTHLY');
      setPrice('');
      setStartDate(new Date().toISOString().slice(0, 10));
      setOwnerId(user?.id || '');
    }

    if (isAdmin) {
      api
        .get<{ users: User[] }>('/api/users')
        .then((res) => setUsers(res.users))
        .catch(() => setUsers([]));
    }
  }, [open, subscription, user?.id, isAdmin]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        customerName,
        billingEmail,
        planName,
        billingCycle,
        price,
        startDate,
        ...(isAdmin && ownerId ? { ownerId } : {}),
      };

      const res = isEditing
        ? await api.patch<{ subscription: Subscription }>(
            `/api/subscriptions/${subscription!.id}`,
            payload
          )
        : await api.post<{ subscription: Subscription }>(
            '/api/subscriptions',
            payload
          );

      onSaved(res.subscription);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to save subscription');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Subscription' : 'New Subscription'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update customer, plan, or billing details.'
              : 'Create a new customer subscription.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="customerName">Customer Name</Label>
              <Input
                id="customerName"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Acme Corp"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="billingEmail">Billing Email</Label>
              <Input
                id="billingEmail"
                type="email"
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
                placeholder="billing@acme.com"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="planName">Plan Name</Label>
              <Input
                id="planName"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Growth"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="billingCycle">Billing Cycle</Label>
              <select
                id="billingCycle"
                value={billingCycle}
                onChange={(e) =>
                  setBillingCycle(e.target.value as BillingCycle)
                }
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="price">Price (USD)</Label>
              <Input
                id="price"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="199.00"
                pattern="^\d+(\.\d{1,2})?$"
                title="Enter a valid decimal amount (e.g. 199.00)"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="startDate">Start Date</Label>
              <Input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
          </div>

          {isAdmin && (
            <div className="space-y-2">
              <Label htmlFor="ownerId">Owning Account Manager</Label>
              <select
                id="ownerId"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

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
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Subscription'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
