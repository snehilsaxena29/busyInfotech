import { Badge } from '@/components/ui/badge';
import type { InvoiceStatus } from '@/lib/types';

export function isOverdueDate(status: InvoiceStatus, dueDate: string): boolean {
  if (status !== 'ISSUED') return false;
  const todayUtc = new Date().toISOString().slice(0, 10);
  return dueDate.slice(0, 10) < todayUtc;
}

export function InvoiceStatusBadge({
  status,
  dueDate,
  isOverdue,
}: {
  status: InvoiceStatus;
  dueDate?: string;
  isOverdue?: boolean;
}) {
  const overdue =
    isOverdue ?? (dueDate ? isOverdueDate(status, dueDate) : false);

  const variantMap: Record<
    InvoiceStatus,
    'default' | 'secondary' | 'destructive' | 'outline'
  > = {
    DRAFT: 'secondary',
    ISSUED: 'outline',
    PAID: 'default',
    VOID: 'destructive',
  };

  const labelMap: Record<InvoiceStatus, string> = {
    DRAFT: 'Draft',
    ISSUED: 'Issued',
    PAID: 'Paid',
    VOID: 'Void',
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <Badge variant={variantMap[status]}>{labelMap[status]}</Badge>
      {overdue && <Badge variant="destructive">Overdue</Badge>}
    </div>
  );
}
