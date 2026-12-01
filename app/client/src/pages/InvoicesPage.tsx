import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Play,
  Search,
  X,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type {
  BulkGenerateReport,
  InvoiceListItem,
  InvoiceListResponse,
  InvoiceStatus,
  User,
} from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { InvoiceStatusBadge } from '@/components/InvoiceStatusBadge';

type SortBy = 'dueDate' | 'amount' | 'status';
type SortOrder = 'asc' | 'desc';

export function InvoicesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'BILLING_ADMIN';

  const [invoices, setInvoices] = useState<InvoiceListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [users, setUsers] = useState<User[]>([]);

  const [bulkBusy, setBulkBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [bulkReport, setBulkReport] = useState<BulkGenerateReport | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const [overdue, setOverdue] = useState<'true' | 'false' | ''>('');
  const [ownerId, setOwnerId] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('dueDate');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    api
      .get<{ users: User[] }>('/api/users')
      .then((res) => setUsers(res.users))
      .catch(() => setUsers([]));
  }, []);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        sortBy,
        sortOrder,
        page: String(page),
        pageSize: String(pageSize),
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (status) params.set('status', status);
      if (overdue) params.set('overdue', overdue);
      if (ownerId) params.set('ownerId', ownerId);

      const res = await api.get<InvoiceListResponse>(
        `/api/invoices?${params.toString()}`
      );
      setInvoices(res.invoices);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load invoices'
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, status, overdue, ownerId, sortBy, sortOrder, page]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  function handleSort(column: SortBy) {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
    setPage(1);
  }

  function clearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setStatus('');
    setOverdue('');
    setOwnerId('');
    setPage(1);
  }

  function renderSortIcon(column: SortBy) {
    if (sortBy !== column) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />;
    }
    return sortOrder === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5" />
    );
  }

  async function handleBulkGenerate() {
    setBulkBusy(true);
    setError(null);
    try {
      const report = await api.post<BulkGenerateReport>(
        '/api/invoices/bulk-generate'
      );
      setBulkReport(report);
      setReportOpen(true);
      await fetchInvoices();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to bulk-generate invoices'
      );
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleExportCsv() {
    setCsvBusy(true);
    setError(null);
    try {
      await api.download('/api/invoices/export/receivables', 'receivables.csv');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to export receivables'
      );
    } finally {
      setCsvBusy(false);
    }
  }

  const hasFilters = Boolean(debouncedSearch || status || overdue || ownerId);
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, total);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Invoices</h2>
          <p className="text-muted-foreground text-sm">
            Search, filter, and sort invoices across all subscriptions you can access.
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={csvBusy}
              onClick={handleExportCsv}
            >
              <Download className="h-4 w-4" />
              {csvBusy ? 'Exporting...' : 'Export Receivables CSV'}
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              disabled={bulkBusy}
              onClick={handleBulkGenerate}
            >
              <Play className="h-4 w-4" />
              {bulkBusy ? 'Generating...' : 'Bulk Generate Invoices'}
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search customer or email..."
                className="pl-9"
              />
            </div>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as InvoiceStatus | '');
                setPage(1);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="ISSUED">Issued</option>
              <option value="PAID">Paid</option>
              <option value="VOID">Void</option>
            </select>

            <select
              value={overdue}
              onChange={(e) => {
                setOverdue(e.target.value as 'true' | 'false' | '');
                setPage(1);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">Overdue: All</option>
              <option value="true">Overdue only</option>
              <option value="false">Not overdue</option>
            </select>

            <div className="flex gap-2">
              <select
                value={ownerId}
                onChange={(e) => {
                  setOwnerId(e.target.value);
                  setPage(1);
                }}
                className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">All Account Managers</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  title="Clear filters"
                  className="px-2"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-3">
          {error}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base">
            {loading
              ? 'Loading...'
              : `${total} matching invoice${total === 1 ? '' : 's'}`}
          </CardTitle>
          {total > 0 && (
            <span className="text-xs text-muted-foreground">
              Showing {startItem}–{endItem} of {total}
            </span>
          )}
        </CardHeader>
        <CardContent>
          {!loading && invoices.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No invoices match your search and filters.
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort('amount')}
                        className="inline-flex items-center gap-1 hover:text-foreground font-medium"
                      >
                        Amount
                        {renderSortIcon('amount')}
                      </button>
                    </TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort('dueDate')}
                        className="inline-flex items-center gap-1 hover:text-foreground font-medium"
                      >
                        Due Date
                        {renderSortIcon('dueDate')}
                      </button>
                    </TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-foreground font-medium"
                      >
                        Status
                        {renderSortIcon('status')}
                      </button>
                    </TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <Link
                          to={`/subscriptions/${inv.subscriptionId}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {inv.subscription.customerName}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {inv.subscription.billingEmail}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {inv.periodStart.slice(0, 10)} →{' '}
                        {inv.periodEnd.slice(0, 10)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {inv.subscription.owner.name}
                      </TableCell>
                      <TableCell className="font-mono">
                        ${Number(inv.amount).toFixed(2)}
                      </TableCell>
                      <TableCell>{inv.dueDate.slice(0, 10)}</TableCell>
                      <TableCell>
                        <InvoiceStatusBadge
                          status={inv.status}
                          isOverdue={inv.isOverdue}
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

              <div className="mt-4 flex items-center justify-between border-t pt-4">
                <div className="text-sm text-muted-foreground">
                  Page {page} of {totalPages}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="gap-1"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk Invoice Generation Report</DialogTitle>
            <DialogDescription>
              {bulkReport
                ? `Processed ${bulkReport.summary.total} active subscription(s): ${bulkReport.summary.generated} generated, ${bulkReport.summary.skipped} skipped, ${bulkReport.summary.failed} failed.`
                : ''}
            </DialogDescription>
          </DialogHeader>

          {bulkReport && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Generated</div>
                  <div className="text-xl font-bold">
                    {bulkReport.summary.generated}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Skipped</div>
                  <div className="text-xl font-bold">
                    {bulkReport.summary.skipped}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Failed</div>
                  <div className="text-xl font-bold">
                    {bulkReport.summary.failed}
                  </div>
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bulkReport.results.map((item) => (
                    <TableRow key={item.subscriptionId}>
                      <TableCell className="font-medium">
                        {item.customerName}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {item.planName} ({item.billingCycle})
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            item.status === 'generated'
                              ? 'default'
                              : item.status === 'skipped'
                                ? 'secondary'
                                : 'destructive'
                          }
                          className="capitalize"
                        >
                          {item.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {item.reason ? (
                          item.reason
                        ) : item.invoiceId ? (
                          <Link
                            to={`/invoices/${item.invoiceId}`}
                            className="text-primary hover:underline"
                          >
                            Open Draft
                          </Link>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
