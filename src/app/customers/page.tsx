"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Clock,
  CreditCard,
  Eye,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  NormalizedPaginationMeta,
  PaginationControls,
  resolvePaginatedList,
} from "@/components/ui/PaginationControls";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  buildCustomerSummaryWhatsAppText,
  openWhatsAppShare,
} from "@/lib/whatsapp";
import {
  ApiError,
  buildQueryCacheKey,
  getActionErrorMessage,
  getQueryCache,
  invalidateQueryCache,
  setQueryCache,
} from "@/lib/api";
import {
  Customer,
  customerService,
  PaymentRecord,
  SaleInvoice,
} from "@/services/backend";

type CustomerDetails = Customer & {
  sales?: SaleInvoice[];
  payments?: PaymentRecord[];
  totalDue?: number;
};

interface CustomersCacheEntry {
  customers: Customer[];
  meta: NormalizedPaginationMeta;
}

export default function CustomersPage() {
  const toast = useToast();

  const initialCache = getQueryCache<CustomersCacheEntry>(
    buildQueryCacheKey("customers", { page: 1, limit: 10 })
  );

  const [customers, setCustomers] = useState<Customer[]>(
    () => initialCache?.customers ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query.trim(), 250);
  const [hasDueOnly, setHasDueOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Modal
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  // Delete confirmation modal (OWNER only)
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteLockRef = useRef(false);

  // Customer Account Ledger Modal (GET /customers/:id)
  const [inspectedCustomer, setInspectedCustomer] =
    useState<CustomerDetails | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [ledgerTab, setLedgerTab] = useState<"purchases" | "payments">(
    "purchases"
  );

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("customers", {
        page,
        limit: pageSize,
        search: debouncedQuery || undefined,
        hasDueOnly: hasDueOnly ? "true" : undefined,
      }),
    [page, pageSize, debouncedQuery, hasDueOnly]
  );

  const fetchCustomers = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await customerService.getAll({
          search: debouncedQuery || undefined,
          hasDueOnly: hasDueOnly || undefined,
          page,
          limit: pageSize,
        });
        const rawList = Array.isArray(res.data) ? res.data : [];
        const resolved = resolvePaginatedList(
          rawList,
          res.meta,
          page,
          pageSize
        );
        setError(null);
        setCustomers(resolved.items);
        setMeta(resolved.meta);
        setQueryCache<CustomersCacheEntry>(cacheKey, {
          customers: resolved.items,
          meta: resolved.meta,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load customers."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedQuery, hasDueOnly, page, pageSize, cacheKey]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<CustomersCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setCustomers(cached.customers);
        setMeta(cached.meta);
        setLoading(false);
      });
    }
    customerService
      .getAll({
        search: debouncedQuery || undefined,
        hasDueOnly: hasDueOnly || undefined,
        page,
        limit: pageSize,
      })
      .then((res) => {
        if (!active) return;
        const rawList = Array.isArray(res.data) ? res.data : [];
        const resolved = resolvePaginatedList(
          rawList,
          res.meta,
          page,
          pageSize
        );
        setError(null);
        setCustomers(resolved.items);
        setMeta(resolved.meta);
        setQueryCache<CustomersCacheEntry>(cacheKey, {
          customers: resolved.items,
          meta: resolved.meta,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load customers."),
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, hasDueOnly, page, pageSize, cacheKey]);

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setShowForm(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email || "");
    setAddress(c.address || "");
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        address: address.trim() || undefined,
      };
      if (editingId) {
        const res = await customerService.update(editingId, payload);
        setCustomers((prev) =>
          prev.map((c) => (c.id === editingId ? { ...c, ...res.data } : c))
        );
        setShowForm(false);
        toast.success(`Updated customer "${res.data.name}".`);
      } else {
        const res = await customerService.create(payload);
        setCustomers((prev) => [
          { ...res.data, totalPurchased: 0, totalDue: 0 },
          ...prev,
        ]);
        setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
        setPage(1);
        setQuery("");
        setHasDueOnly(false);
        invalidateQueryCache("customers:");
        setShowForm(false);
        toast.success(`Added customer "${res.data.name}".`);
      }
      void fetchCustomers(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to save customer."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteLockRef.current || deleting) return;
    const target = deleteTarget;
    const previousCustomers = customers;
    const previousMeta = meta;

    deleteLockRef.current = true;
    setDeleting(true);
    setCustomers((prev) => prev.filter((c) => c.id !== target.id));
    setMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
    setDeleteTarget(null);

    try {
      await customerService.remove(target.id);
      toast.success(`Deleted customer "${target.name}".`);
      void fetchCustomers(true);
    } catch (err) {
      setCustomers(previousCustomers);
      setMeta(previousMeta);
      const raw = getActionErrorMessage(err, "Failed to delete customer.");
      const isConstraint =
        /foreign key|constraint|referenced|sale|payment/i.test(raw) ||
        (err instanceof ApiError && (err.status === 409 || err.status === 400 || err.status === 500));
      toast.error(
        isConstraint
          ? "Cannot delete this customer because they already have sales or payment history."
          : raw
      );
    } finally {
      deleteLockRef.current = false;
      setDeleting(false);
    }
  };

  const handleInspect = async (id: string) => {
    setInspectLoading(true);
    setInspectedCustomer(null);
    setLedgerTab("purchases");
    try {
      const res = await customerService.getById(id);
      setInspectedCustomer(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load customer ledger."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const visibleCustomers = useMemo(() => {
    if (!hasDueOnly) return customers;
    return customers.filter((c) => Number(c.totalDue || 0) > 0);
  }, [customers, hasDueOnly]);

  const stats = useMemo(() => {
    const totalSales = customers.reduce(
      (sum, c) => sum + Number(c.totalPurchased || 0),
      0
    );
    const totalDue = customers.reduce(
      (sum, c) => sum + Number(c.totalDue || 0),
      0
    );
    const customersWithDue = customers.filter(
      (c) => Number(c.totalDue || 0) > 0
    ).length;
    return {
      totalCustomers: meta.total > 0 ? meta.total : customers.length,
      totalSales,
      totalDue,
      customersWithDue,
    };
  }, [customers, meta.total]);

  const inspectedTotalPurchased = useMemo(() => {
    if (!inspectedCustomer) return 0;
    if (inspectedCustomer.totalPurchased !== undefined) {
      return Number(inspectedCustomer.totalPurchased || 0);
    }
    if (!inspectedCustomer.sales) return 0;
    return inspectedCustomer.sales.reduce(
      (sum, s) => sum + Number(s.totalAmount || 0),
      0
    );
  }, [inspectedCustomer]);

  const inspectedTotalDue = useMemo(() => {
    if (!inspectedCustomer) return 0;
    if (inspectedCustomer.totalDue !== undefined) {
      return Number(inspectedCustomer.totalDue || 0);
    }
    return (inspectedCustomer.sales || []).reduce(
      (sum, s) => sum + Number(s.dueAmount || 0),
      0
    );
  }, [inspectedCustomer]);

  return (
    <AppShell
      title="Customers"
      titleMuted="Directory"
      subtitle="Manage buyer accounts, purchase history, and outstanding due balances"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void fetchCustomers(false)}
            aria-label="Refresh customers"
            title="Refresh customers"
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Add Customer</span>
          </button>
        </div>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchCustomers(false)}
        />
      )}

      {/* Financial Customer KPI Strip (4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-3.5 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-emerald-100/85">
            Total Customers
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.totalCustomers} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Customer Sales
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber
              value={stats.totalSales}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Outstanding Due
          </p>
          <div
            className={`mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold ${
              stats.totalDue > 0 ? "text-amber-600" : "text-[#0D7A47]"
            }`}
          >
            <AnimatedNumber
              value={stats.totalDue}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Customers with Due
          </p>
          <div
            className={`mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold ${
              stats.customersWithDue > 0 ? "text-amber-600" : "text-zinc-900"
            }`}
          >
            <AnimatedNumber value={stats.customersWithDue} />
          </div>
        </div>
      </div>

      {/* Create / Edit Customer Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? "Edit Customer" : "Add New Customer"}
        subtitle="Save buyer account details"
        icon={<Users className="h-4 w-4" />}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Apex Computers"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Phone
              </label>
              <input
                type="text"
                required
                minLength={6}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+8801711000001"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Email (optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="buyer@apex.com"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Address (optional)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Dhaka"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? "Saving..."
                  : editingId
                    ? "Update Customer"
                    : "Save Customer"}
              </span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Delete Confirmation Modal */}
      <AnimatedModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Customer"
        subtitle="Confirm buyer account removal"
        icon={<AlertTriangle className="h-4 w-4 text-red-600" />}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-zinc-600">
              Are you sure you want to delete{" "}
              <strong className="font-semibold text-zinc-900">
                {deleteTarget.name}
              </strong>
              ? Customers with existing invoices or payments cannot be deleted.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? "Deleting..." : "Delete Customer"}</span>
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Customer Account Ledger Modal (GET /customers/:id) */}
      <AnimatedModal
        open={Boolean(inspectedCustomer) || inspectLoading}
        onClose={() => setInspectedCustomer(null)}
        title={inspectedCustomer?.name || "Customer Account Ledger"}
        subtitle={
          inspectedCustomer
            ? `${inspectedCustomer.phone}${
                inspectedCustomer.address
                  ? ` · ${inspectedCustomer.address}`
                  : ""
              }`
            : "Loading customer ledger..."
        }
        icon={<Users className="h-4 w-4" />}
        maxWidthClass="max-w-2xl"
      >
        {inspectLoading ? (
          <p className="py-8 text-center text-sm text-zinc-400">
            Loading customer ledger...
          </p>
        ) : inspectedCustomer ? (
          <div className="space-y-4 text-xs">
            {/* Customer Summary Header + Quick Actions */}
            <div className="rounded-2xl bg-[#F8F9FA] p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2 sm:col-span-2 space-y-1">
                  <p className="font-semibold text-zinc-900 text-[13px]">
                    {inspectedCustomer.name}
                  </p>
                  <p className="text-zinc-500 flex items-center gap-1.5">
                    <Phone className="h-3 w-3" />
                    <span>{inspectedCustomer.phone}</span>
                  </p>
                  {inspectedCustomer.address && (
                    <p className="text-zinc-500 flex items-center gap-1.5">
                      <MapPin className="h-3 w-3" />
                      <span>{inspectedCustomer.address}</span>
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-zinc-400">Total Purchased</p>
                  <p className="mt-0.5 text-sm font-bold text-zinc-900 tabular-nums">
                    ৳
                    {inspectedTotalPurchased.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Total Due</p>
                  <p
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      inspectedTotalDue > 0
                        ? "text-amber-600"
                        : "text-[#0D7A47]"
                    }`}
                  >
                    ৳
                    {inspectedTotalDue.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200/70">
                <Link
                  href={`/sales?customerId=${inspectedCustomer.id}`}
                  onClick={() => setInspectedCustomer(null)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#096138]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>+ New Sale</span>
                </Link>
                {inspectedTotalDue > 0 && (
                  <Link
                    href={`/payments?customerId=${inspectedCustomer.id}`}
                    onClick={() => setInspectedCustomer(null)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-amber-600"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Collect Due</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Ledger Section Tabs */}
            <div className="flex items-center gap-1 rounded-full bg-[#F5F6F8] p-1 w-fit">
              <button
                type="button"
                onClick={() => setLedgerTab("purchases")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  ledgerTab === "purchases"
                    ? "bg-[#0D7A47] text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                <span>
                  Purchase History (
                  {inspectedCustomer.sales?.length ?? 0})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setLedgerTab("payments")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  ledgerTab === "payments"
                    ? "bg-[#0D7A47] text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>
                  Payment History ({inspectedCustomer.payments?.length ?? 0})
                </span>
              </button>
            </div>

            {ledgerTab === "purchases" ? (
              <div className="space-y-2.5 max-h-64 overflow-y-auto thin-scrollbar pr-1">
                {!inspectedCustomer.sales ||
                inspectedCustomer.sales.length === 0 ? (
                  <p className="py-8 text-center text-zinc-400">
                    No sales invoices recorded with this customer yet.
                  </p>
                ) : (
                  inspectedCustomer.sales.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <Link
                            href={`/sales/${s.id}`}
                            onClick={() => setInspectedCustomer(null)}
                            className="inline-flex items-center gap-1 font-mono font-semibold text-[#0D7A47] hover:underline"
                          >
                            <span>{s.invoiceNumber}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                          <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 mt-0.5">
                            <Calendar className="h-3 w-3" />
                            <span>
                              {new Date(s.saleDate).toLocaleDateString()}
                            </span>
                            {(s._count?.items !== undefined || s.items) && (
                              <span>
                                · {s._count?.items ?? s.items?.length ?? 0}{" "}
                                {(s._count?.items ?? s.items?.length ?? 0) === 1
                                  ? "unit"
                                  : "units"}
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold text-zinc-900">
                            Total: ৳{Number(s.totalAmount).toFixed(2)}
                          </p>
                          <p className="text-[11px]">
                            <span className="text-[#0D7A47] font-medium">
                              Paid ৳{Number(s.paidAmount).toFixed(2)}
                            </span>{" "}
                            ·{" "}
                            <span
                              className={
                                Number(s.dueAmount) > 0
                                  ? "text-amber-600 font-semibold"
                                  : "text-zinc-400"
                              }
                            >
                              Due ৳{Number(s.dueAmount).toFixed(2)}
                            </span>
                          </p>
                        </div>
                      </div>

                      {s.items && s.items.length > 0 && (
                        <div className="space-y-1.5 border-t border-zinc-200/60 pt-2">
                          {s.items.map((item) => {
                            const qty = Math.max(1, Number(item.quantity ?? 1));
                            const unitPrice = Number(item.salePrice || 0);
                            const lineTotal = unitPrice * qty;
                            return (
                              <div
                                key={item.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-1.5 text-[11px]"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="font-medium text-zinc-800 truncate">
                                    {item.inventoryItem?.product?.name ||
                                      "Inventory Item"}
                                  </span>
                                  <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-1.5 py-0.5 text-[9.5px] font-semibold text-indigo-700">
                                    {qty}{" "}
                                    {item.unit ||
                                      item.inventoryItem?.unit ||
                                      item.inventoryItem?.product?.unit ||
                                      "PCS"}
                                  </span>
                                </div>
                                <span className="font-semibold text-zinc-700 tabular-nums shrink-0">
                                  {qty > 1
                                    ? `${qty} × ৳${unitPrice.toFixed(2)} = ৳${lineTotal.toFixed(2)}`
                                    : `৳${lineTotal.toFixed(2)}`}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto thin-scrollbar pr-1">
                {!inspectedCustomer.payments ||
                inspectedCustomer.payments.length === 0 ? (
                  <p className="py-8 text-center text-zinc-400">
                    No payments recorded for this customer yet.
                  </p>
                ) : (
                  inspectedCustomer.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-zinc-900">
                            {pay.paymentMethod}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            {new Date(pay.paymentDate).toLocaleDateString()}
                          </span>
                        </div>
                        {pay.notes && (
                          <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                            {pay.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold text-[#0D7A47] tabular-nums shrink-0">
                        +৳
                        {Number(pay.amount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ) : null}
      </AnimatedModal>

      {/* Search & Due Filter Toolbar */}
      <div className="gsap-bento-card bento-card p-3 sm:p-4 flex items-center justify-between gap-2">
        <SearchInput
          value={query}
          onChange={(val) => {
            setQuery(val);
            setPage(1);
          }}
          searching={query.trim() !== debouncedQuery}
          placeholder="Search name or phone..."
          className="min-w-0 flex-1 sm:max-w-xs py-1.5 sm:py-2"
        />
        <button
          type="button"
          onClick={() => {
            setHasDueOnly((prev) => !prev);
            setPage(1);
          }}
          aria-label="Has Due Only"
          title="Filter customers with due balance"
          className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
            hasDueOnly
              ? "bg-amber-500 text-white"
              : "bg-[#F5F6F8] text-zinc-600 border border-zinc-200/70 hover:text-zinc-900"
          }`}
        >
          <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>
      </div>

      {/* Customer Cards Grid */}
      {loading && visibleCustomers.length === 0 ? (
        <CardGridSkeleton count={6} />
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleCustomers.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            {hasDueOnly
              ? "No customers currently have an outstanding due balance."
              : "No customers match your search."}
          </div>
        ) : (
          visibleCustomers.map((c) => {
            const totalPurchased = Number(c.totalPurchased || 0);
            const totalDue = Number(c.totalDue || 0);
            const hasDue = totalDue > 0;
            return (
              <div
                key={c.id}
                className={`gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4 ${
                  hasDue ? "border-amber-200/80" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                      <Users className="h-4 w-4" />
                    </span>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-[15px] font-semibold text-zinc-900 truncate">
                        {c.name}
                      </h3>
                      <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span className="truncate">{c.phone}</span>
                      </p>
                      {c.email && (
                        <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                          <Mail className="h-3 w-3 shrink-0" />
                          <span className="truncate">{c.email}</span>
                        </p>
                      )}
                      {c.address && (
                        <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">{c.address}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      aria-label={`Edit ${c.name}`}
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(c)}
                      aria-label={`Delete ${c.name}`}
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Balance Strip above footer */}
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3 py-2 text-xs">
                  <span className="text-zinc-500 tabular-nums">
                    Purchased:{" "}
                    <strong className="font-semibold text-zinc-900">
                      ৳
                      {totalPurchased.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </strong>
                  </span>
                  {hasDue ? (
                    <span className="rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums">
                      Due: ৳
                      {totalDue.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#E7F4ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#0D7A47]">
                      Clear
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-400">
                    Added {new Date(c.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppShare(
                          c.phone,
                          buildCustomerSummaryWhatsAppText({
                            name: c.name,
                            phone: c.phone,
                            totalBills: c._count?.sales ?? 0,
                            totalPurchased,
                            totalPaid: Math.max(0, totalPurchased - totalDue),
                            totalDue,
                          })
                        )
                      }
                      title="Share Total Summary on WhatsApp"
                      aria-label={`Share ${c.name} summary on WhatsApp`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleInspect(c.id)}
                      className="inline-flex items-center gap-1 font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Invoices</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      )}

      {!loading && meta.total > 0 && (
        <div className="bento-card px-4 sm:px-6 pb-4">
          <PaginationControls
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setPageSize(nextLimit);
              setPage(1);
            }}
            itemLabel="customers"
          />
        </div>
      )}
    </AppShell>
  );
}
