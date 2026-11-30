import { useAuth } from '@/context/AuthContext';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Dashboard</h2>
        <p className="text-muted-foreground">
          Signed in as {user?.name} ({user?.role === 'BILLING_ADMIN' ? 'Billing Admin' : 'Account Manager'}).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Authentication Active</CardTitle>
          <CardDescription>
            Role-based access control is enforced on the server. Subscriptions, invoices, and billing metrics will appear here as we build the next phases.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {user?.role === 'BILLING_ADMIN'
            ? 'You have full Billing Admin permissions: manage all subscriptions, collaborators, issue/pay/void invoices, credit notes, and bulk generation.'
            : 'You have Account Manager permissions: create subscriptions and manage/create draft invoices for subscriptions you own or collaborate on.'}
        </CardContent>
      </Card>
    </div>
  );
}
