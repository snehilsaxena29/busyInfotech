export type Role = 'BILLING_ADMIN' | 'ACCOUNT_MANAGER';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'VOID';
export type InvoiceEventType =
  | 'CREATED'
  | 'STATUS_CHANGED'
  | 'DUE_DATE_CHANGED'
  | 'CREDIT_NOTE_ISSUED'
  | 'NOTE_ADDED';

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

export interface CreditNote {
  id: string;
  invoiceId: string;
  amount: string;
  reason: string;
  issuedById: string;
  createdAt: string;
  issuedBy: Pick<User, 'id' | 'name' | 'email'>;
}

export interface InvoiceEvent {
  id: string;
  invoiceId: string;
  type: InvoiceEventType;
  oldStatus: InvoiceStatus | null;
  newStatus: InvoiceStatus | null;
  note: string | null;
  amount: string | null;
  creditNoteId: string | null;
  actorId: string;
  createdAt: string;
  actor: Pick<User, 'id' | 'name' | 'email' | 'role'>;
}

export interface InvoiceDetail {
  id: string;
  subscriptionId: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  dueDate: string;
  status: InvoiceStatus;
  isOverdue: boolean;
  issuedAt: string | null;
  paidAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  alertDismissedAt: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  subscription: {
    id: string;
    customerName: string;
    billingEmail: string;
    planName: string;
    billingCycle: BillingCycle;
    owner: Pick<User, 'id' | 'name' | 'email'>;
  };
  createdBy: Pick<User, 'id' | 'name' | 'email'>;
  creditNotes: CreditNote[];
  events: InvoiceEvent[];
}

export interface InvoiceListItem {
  id: string;
  subscriptionId: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  dueDate: string;
  status: InvoiceStatus;
  isOverdue: boolean;
  createdAt: string;
  subscription: {
    id: string;
    customerName: string;
    billingEmail: string;
    planName: string;
    billingCycle: BillingCycle;
    ownerId: string;
    owner: Pick<User, 'id' | 'name' | 'email'>;
  };
}

export interface InvoiceListResponse {
  invoices: InvoiceListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface BulkGenerateItemResult {
  subscriptionId: string;
  customerName: string;
  planName: string;
  billingCycle: BillingCycle;
  status: 'generated' | 'skipped' | 'failed';
  invoiceId?: string;
  reason?: string;
}

export interface BulkGenerateReport {
  summary: {
    total: number;
    generated: number;
    skipped: number;
    failed: number;
  };
  results: BulkGenerateItemResult[];
}

export interface DashboardData {
  headlines: {
    issuedThisMonthCount: number;
    issuedThisMonthAmount: string;
    revenueCollectedThisMonth: string;
    receivablesCount: number;
    receivablesAmount: string;
    overdueCount: number;
    overdueAmount: string;
  };
  byStatus: Array<{
    status: InvoiceStatus;
    count: number;
    totalAmount: string;
  }>;
  byPlan: Array<{
    planName: string;
    count: number;
    totalAmount: string;
  }>;
  weeklyRevenue: Array<{
    weekStart: string;
    label: string;
    revenue: number;
  }>;
}

export interface OverdueAlert {
  id: string;
  subscriptionId: string;
  periodStart: string;
  periodEnd: string;
  amount: string;
  dueDate: string;
  status: InvoiceStatus;
  subscription: {
    id: string;
    customerName: string;
    billingEmail: string;
    planName: string;
    owner: Pick<User, 'id' | 'name' | 'email'>;
  };
}

export interface AlertsResponse {
  count: number;
  alerts: OverdueAlert[];
}
