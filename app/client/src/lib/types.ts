export type Role = 'BILLING_ADMIN' | 'ACCOUNT_MANAGER';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'VOID';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface SubscriptionCollaborator {
  subscriptionId: string;
  userId: string;
  createdAt: string;
  user: User;
}

export interface Subscription {
  id: string;
  customerName: string;
  billingEmail: string;
  planName: string;
  billingCycle: BillingCycle;
  price: string;
  startDate: string;
  archivedAt: string | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  owner: User;
  collaborators: SubscriptionCollaborator[];
  _count?: {
    invoices: number;
  };
}

export interface SubscriptionInvoiceSummary {
  id: string;
  subscriptionId: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  dueDate: string;
  status: InvoiceStatus;
  issuedAt: string | null;
  paidAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  createdBy: Pick<User, 'id' | 'name' | 'email'>;
  _count?: {
    creditNotes: number;
    events: number;
  };
}

export interface SubscriptionDetail extends Subscription {
  invoices: SubscriptionInvoiceSummary[];
}
