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

  const styleMap: Record<InvoiceStatus, string> = {
    DRAFT:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700',
    ISSUED:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70',
    PAID:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70',
    VOID:
      'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800/70 dark:text-stone-400 dark:border-stone-700',
  };

  const labelMap: Record<InvoiceStatus, string> = {
    DRAFT: 'Draft',
    ISSUED: 'Issued',
    PAID: 'Paid',
    VOID: 'Void',
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <Badge variant="outline" className={styleMap[status]}>
        {labelMap[status]}
      </Badge>
      {overdue && (
        <Badge
          variant="outline"
          className="bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70"
        >
          Overdue
        </Badge>
      )}
    </div>
  );
}
