"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  CreditCard,
  Loader2,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import {
  DateRangeFilter,
  DateRangeValue,
  toDateRangeBounds,
} from "@/components/ui/DateRangeFilter";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  NormalizedPaginationMeta,
  PaginationControls,
  resolvePaginatedList,
} from "@/components/ui/PaginationControls";
import { MobileRowsSkeleton, TableRowsSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  ApiError,
  buildQueryCacheKey,
  getActionErrorMessage,
  getQueryCache,
  invalidateQueryCache,
  setQueryCache,
} from "@/lib/api";
import {
  PaymentMethod,
  PurchaseOrder,
  purchaseService,
  Supplier,
  SupplierPayment,
  supplierPaymentService,
  supplierService,
} from "@/services/backend";

const SUPPLIER_PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "BANK",
  "BKASH",
  "NAGAD",
];

interface SupplierPaymentsCacheEntry {
  payments: SupplierPayment[];
  meta: NormalizedPaginationMeta;
  duePurchases: PurchaseOrder[];
  suppliers: Supplier[];
}

function getPurchaseDue(p: PurchaseOrder): number {
  if (p.dueAmount !== undefined && p.dueAmount !== null) {
    return Math.max(0, Number(p.dueAmount) || 0);
  }
  return Math.max(
    0,
    (Number(p.totalAmount || 0) || 0) - (Number(p.paidAmount || 0) || 0)
  );
}

function getPurchaseOrderRef(p: PurchaseOrder): string {
  const inv = p.invoiceNumber?.trim();
  if (inv) return inv;
  const id = p.id ?? "";
  return id ? `PO #${id.slice(0, 8)}` : "N/A";
}

function getPaymentPurchaseRef(pay: SupplierPayment): string {
  const inv = pay.purchase?.invoiceNumber?.trim();
  if (inv) return inv;
  const pid = pay.purchaseId ?? pay.purchase?.id ?? "";
  return pid ? `PO #${pid.slice(0, 8)}` : "N/A";
}

function formatSafeDate(raw?: string | null): string {
  if (!raw) return "—";
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? "—" : dt.toLocaleDateString();
}

export function SupplierPaymentsTab({
  openSignal,
  refreshSignal,
}: {
  openSignal: number;
  refreshSignal: number;
}) {
  const toast = useToast();

  const [supplierFilter, setSupplierFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 250);
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    startDate: "",
    endDate: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const dateBounds = useMemo(
    () => toDateRangeBounds(dateRange.startDate, dateRange.endDate),
    [dateRange.startDate, dateRange.endDate]
  );

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("supplier-payments", {
        page,
        limit: pageSize,
        supplierId: supplierFilter || undefined,
        paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedSearch || undefined,
      }),
    [
      page,
      pageSize,
      supplierFilter,
      methodFilter,
      dateBounds,
      debouncedSearch,
    ]
  );

  const initialCache = getQueryCache<SupplierPaymentsCacheEntry>(cacheKey);

  const [payments, setPayments] = useState<SupplierPayment[]>(
    () => initialCache?.payments ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [duePurchases, setDuePurchases] = useState<PurchaseOrder[]>(
    () => initialCache?.duePurchases ?? []
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(
    () => initialCache?.suppliers ?? []
  );
  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Record Supplier Payment Modal
  const [showForm, setShowForm] = useState(false);
  const [modalSupplierId, setModalSupplierId] = useState("");
  const [purchaseId, setPurchaseId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [payRes, purRes, supRes] = await Promise.all([
          supplierPaymentService.getAll({
            supplierId: supplierFilter || undefined,
            paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
            startDate: dateBounds.startIso,
            endDate: dateBounds.endIso,
            search: debouncedSearch || undefined,
            page,
            limit: pageSize,
          }),
          purchaseService.getAll({ dueOnly: true, limit: 100 }),
          supplierService.getAll({ limit: 100 }),
        ]);
        const rawList = Array.isArray(payRes.data) ? payRes.data : [];
        const resolved = resolvePaginatedList(
          rawList,
          payRes.meta,
          page,
          pageSize
        );
        const dueList = (Array.isArray(purRes.data) ? purRes.data : []).filter(
          (p) => getPurchaseDue(p) > 0
        );
        const supplierList = Array.isArray(supRes.data) ? supRes.data : [];

        setError(null);
        setPayments(resolved.items);
        setMeta(resolved.meta);
        setDuePurchases(dueList);
        setSuppliers(supplierList);
        setQueryCache<SupplierPaymentsCacheEntry>(cacheKey, {
          payments: resolved.items,
          meta: resolved.meta,
          duePurchases: dueList,
          suppliers: supplierList,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load supplier payments."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      supplierFilter,
      methodFilter,
      dateBounds,
      debouncedSearch,
      page,
      pageSize,
      cacheKey,
    ]
  );

  const openRecordModal = useCallback(
    (preselectPurchase?: PurchaseOrder) => {
      if (preselectPurchase) {
        setModalSupplierId(preselectPurchase.supplierId);
        setPurchaseId(preselectPurchase.id);
        setAmount(String(getPurchaseDue(preselectPurchase)));
      } else {
        const targetSup = supplierFilter || "";
        setModalSupplierId(targetSup);
        const candidates = targetSup
          ? duePurchases.filter((p) => p.supplierId === targetSup)
          : duePurchases;
        if (targetSup && candidates.length > 0) {
          const total = candidates.reduce(
            (sum, p) => sum + getPurchaseDue(p),
            0
          );
          setPurchaseId("__ALL_FIFO__");
          setAmount(String(total));
        } else if (candidates.length === 1) {
          setPurchaseId(candidates[0].id);
          setAmount(String(getPurchaseDue(candidates[0])));
        } else {
          setPurchaseId("");
          setAmount("");
        }
      }
      setPaymentMethod("CASH");
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setNotes("");
      setShowForm(true);
    },
    [supplierFilter, duePurchases]
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [payRes, purRes, supRes] = await Promise.all([
          supplierPaymentService.getAll({
            supplierId: supplierFilter || undefined,
            paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
            startDate: dateBounds.startIso,
            endDate: dateBounds.endIso,
            search: debouncedSearch || undefined,
            page,
            limit: pageSize,
          }),
          purchaseService.getAll({ dueOnly: true, limit: 100 }),
          supplierService.getAll({ limit: 100 }),
        ]);
        if (!active) return;
        const rawList = Array.isArray(payRes.data) ? payRes.data : [];
        const resolved = resolvePaginatedList(
          rawList,
          payRes.meta,
          page,
          pageSize
        );
        const dueList = (Array.isArray(purRes.data) ? purRes.data : []).filter(
          (p) => getPurchaseDue(p) > 0
        );
        const supplierList = Array.isArray(supRes.data) ? supRes.data : [];
        setError(null);
        setPayments(resolved.items);
        setMeta(resolved.meta);
        setDuePurchases(dueList);
        setSuppliers(supplierList);
        setQueryCache<SupplierPaymentsCacheEntry>(cacheKey, {
          payments: resolved.items,
          meta: resolved.meta,
          duePurchases: dueList,
          suppliers: supplierList,
        });
      } catch (err) {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load supplier payments."),
          auth: isAuth,
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [
    supplierFilter,
    methodFilter,
    dateBounds,
    debouncedSearch,
    page,
    pageSize,
    cacheKey,
    refreshSignal,
  ]);

  useEffect(() => {
    if (openSignal > 0) {
      queueMicrotask(() => openRecordModal());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  const ALL_UNPAID_FIFO = "__ALL_FIFO__";
  const modalDuePurchases = useMemo(() => {
    if (!modalSupplierId) return duePurchases;
    return duePurchases.filter((p) => p.supplierId === modalSupplierId);
  }, [duePurchases, modalSupplierId]);

  const isBulkFifo = Boolean(modalSupplierId) && purchaseId === ALL_UNPAID_FIFO;
  const combinedSupplierDue = useMemo(
    () => modalDuePurchases.reduce((sum, p) => sum + getPurchaseDue(p), 0),
    [modalDuePurchases]
  );

  const selectedPurchase = duePurchases.find((p) => p.id === purchaseId);
  const maxDue = isBulkFifo
    ? combinedSupplierDue
    : selectedPurchase
      ? getPurchaseDue(selectedPurchase)
      : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    if (!purchaseId) {
      toast.error("Please select a purchase order or All Unpaid Bills mode.");
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Payment amount must be greater than 0.");
      return;
    }
    if (maxDue !== undefined && amt > maxDue) {
      toast.error(
        `Amount cannot exceed remaining due (৳${maxDue.toFixed(2)}).`
      );
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      if (isBulkFifo && modalSupplierId) {
        await supplierPaymentService.createBulk({
          supplierId: modalSupplierId,
          amount: amt,
          paymentMethod,
          paymentDate: paymentDate
            ? new Date(`${paymentDate}T12:00:00.000Z`).toISOString()
            : undefined,
          notes: notes.trim() || undefined,
        });
      } else {
        await supplierPaymentService.create({
          purchaseId,
          amount: amt,
          paymentMethod,
          paymentDate: paymentDate
            ? new Date(`${paymentDate}T12:00:00.000Z`).toISOString()
            : undefined,
          notes: notes.trim() || undefined,
        });
      }
      toast.success(
        `Recorded supplier payment of ৳${amt.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`
      );
      setPage(1);
      setSearchQuery("");
      setSupplierFilter("");
      setMethodFilter("ALL");
      setDateRange({ startDate: "", endDate: "" });
      invalidateQueryCache("supplier-payments:");
      invalidateQueryCache("purchases:");
      invalidateQueryCache("suppliers:");
      invalidateQueryCache("dashboard:");
      setShowForm(false);
      void fetchAll(true);
    } catch (err) {
      toast.error(
        getActionErrorMessage(err, "Failed to record supplier payment.")
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const stats = useMemo(() => {
    const totalDue = duePurchases.reduce(
      (sum, p) => sum + getPurchaseDue(p),
      0
    );
    const totalPaid = payments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );
    return {
      totalDue,
      totalPaid,
      dueCount: duePurchases.length,
    };
  }, [duePurchases, payments]);

  return (
    <div className="space-y-4">
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchAll(false)}
        />
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Total Paid to Suppliers
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.totalPaid} decimals={2} prefix="৳" />
          </div>
        </div>

        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Total Supplier Due ({stats.dueCount}{" "}
            {stats.dueCount === 1 ? "order" : "orders"})
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber
              value={stats.totalDue}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>

        <div className="gsap-bento-card bento-card p-4 sm:p-5 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11.5px] font-medium text-zinc-400">
              Supplier Payouts
            </p>
            <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-zinc-900">
              <AnimatedNumber value={meta.total || payments.length} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => openRecordModal()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Pay Supplier</span>
          </button>
        </div>
      </div>

      {/* Due Purchases List */}
      {duePurchases.length > 0 && (
        <div className="gsap-bento-card bento-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-zinc-900">
              Unpaid &amp; Partial Purchases ({duePurchases.length})
            </h3>
            <button
              type="button"
              onClick={() => void fetchAll(false)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-[#0D7A47] cursor-pointer"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {duePurchases.slice(0, 6).map((p) => {
              const due = getPurchaseDue(p);
              return (
                <div
                  key={p.id}
                  className="rounded-2xl bg-[#F7F8FA] border border-zinc-200/60 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-zinc-900 truncate">
                        {getPurchaseOrderRef(p)}
                      </span>
                      <PurchaseStatusBadge status={p.status} />
                    </div>
                    <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                      {p.supplier?.name || "Supplier"} · Due{" "}
                      <strong className="text-amber-600 tabular-nums">
                        ৳
                        {due.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRecordModal(p)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                  >
                    <Wallet className="h-3 w-3" />
                    <span>Pay</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Record Supplier Payment Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Record Supplier Payment"
        subtitle="Pay due balance on an unpaid or partial purchase order"
        icon={<ArrowDownLeft className="h-4 w-4" />}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Step 1 · Supplier
            </label>
            <SearchableSelect
              value={modalSupplierId}
              onChange={(nextSup) => {
                setModalSupplierId(nextSup);
                const matches = nextSup
                  ? duePurchases.filter((p) => p.supplierId === nextSup)
                  : duePurchases;
                if (nextSup && matches.length > 0) {
                  const total = matches.reduce(
                    (sum, p) => sum + getPurchaseDue(p),
                    0
                  );
                  setPurchaseId(ALL_UNPAID_FIFO);
                  setAmount(String(total));
                } else if (matches.length === 1) {
                  setPurchaseId(matches[0].id);
                  setAmount(String(getPurchaseDue(matches[0])));
                } else {
                  setPurchaseId("");
                  setAmount("");
                }
              }}
              options={suppliers.map((s) => ({
                value: s.id,
                label: s.name,
                sublabel: s.phone,
              }))}
              emptyOptionLabel="All Suppliers with Pending Dues"
              placeholder="All Suppliers with Pending Dues"
              searchPlaceholder="Search supplier name or phone..."
              ariaLabel="Supplier"
            />
            {modalSupplierId && (
              <div className="mt-2 rounded-xl bg-amber-50/80 border border-amber-200/80 px-3 py-2 text-xs flex items-center justify-between">
                <span className="text-amber-800 font-medium">
                  {modalDuePurchases.length} unpaid{" "}
                  {modalDuePurchases.length === 1 ? "bill" : "bills"}
                </span>
                <span className="font-bold text-amber-700 tabular-nums">
                  Total Due: ৳
                  {combinedSupplierDue.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Step 2 · Invoice / Allocation Mode
            </label>
            <select
              required
              value={purchaseId}
              onChange={(e) => {
                const id = e.target.value;
                setPurchaseId(id);
                if (id === ALL_UNPAID_FIFO) {
                  setAmount(String(combinedSupplierDue));
                } else {
                  const found = duePurchases.find((p) => p.id === id);
                  if (found) setAmount(String(getPurchaseDue(found)));
                }
              }}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            >
              {modalSupplierId && modalDuePurchases.length > 0 ? (
                <option value={ALL_UNPAID_FIFO}>
                  All Unpaid Bills (Total Due — Auto FIFO)
                </option>
              ) : (
                <option value="">
                  {modalDuePurchases.length === 0
                    ? "No unpaid purchases for selection"
                    : "Select due purchase order..."}
                </option>
              )}
              {modalDuePurchases.map((p) => (
                <option key={p.id} value={p.id}>
                  {getPurchaseOrderRef(p)} — Due: ৳
                  {getPurchaseDue(p).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}{" "}
                  ({p.supplier?.name || "Supplier"})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Step 3 · Amount (৳)
                {maxDue !== undefined ? ` (Max ৳${maxDue.toFixed(2)})` : ""}
              </label>
              <input
                type="number"
                required
                min={0.01}
                max={maxDue}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                {SUPPLIER_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {maxDue !== undefined && Number(amount) > 0 && (
            <div className="rounded-xl bg-[#F4FBF7] border border-emerald-200/70 px-3 py-2 text-xs text-[#0D7A47] font-medium tabular-nums">
              Paying ৳
              {Number(amount).toLocaleString("en-US", {
                minimumFractionDigits: 2,
              })}{" "}
              → {isBulkFifo ? "Remaining Total Due" : "Remaining Order Due"}: ৳
              {Math.max(0, maxDue - Number(amount)).toLocaleString("en-US", {
                minimumFractionDigits: 2,
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="TrxID or receipt note"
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
              disabled={duePurchases.length === 0 || submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Saving..." : "Save Payment"}</span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Supplier Payments History Table */}
      <div className="gsap-bento-card bento-card p-4 sm:p-6">
        <div className="pb-4 border-b border-zinc-100 space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={(val) => {
                  setSearchQuery(val);
                  setPage(1);
                }}
                searching={searchQuery.trim() !== debouncedSearch}
                placeholder="Search PO or supplier..."
                className="min-w-0 flex-1 sm:flex-initial sm:w-60 py-1.5"
              />

              <div className="w-44 shrink-0">
                <SearchableSelect
                  variant="filter"
                  value={supplierFilter}
                  onChange={(val) => {
                    setSupplierFilter(val);
                    setPage(1);
                  }}
                  options={suppliers.map((s) => ({
                    value: s.id,
                    label: s.name,
                    sublabel: s.phone,
                  }))}
                  emptyOptionLabel="All Suppliers"
                  placeholder="All Suppliers"
                  searchPlaceholder="Search supplier..."
                  ariaLabel="Filter by supplier"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(["ALL", ...SUPPLIER_PAYMENT_METHODS] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMethodFilter(m);
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    methodFilter === m
                      ? "bg-[#0D7A47] text-white"
                      : "bg-[#F5F6F8] text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <DateRangeFilter
            value={dateRange}
            onChange={(next) => {
              setDateRange(next);
              setPage(1);
            }}
          />
        </div>

        {/* Mobile Cards */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <MobileRowsSkeleton count={5} />
          ) : payments.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No supplier payments recorded yet.
            </p>
          ) : (
            payments.map((pay, idx) => (
              <div
                key={pay.id || `sp-mob-${idx}`}
                className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-zinc-900 truncate">
                      {pay.supplier?.name || "Supplier"}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {getPaymentPurchaseRef(pay)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13px] font-semibold text-red-600 tabular-nums">
                      -৳
                      {(Number(pay.amount || 0) || 0).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                    <p className="text-[10.5px] text-zinc-400">
                      {pay.paymentMethod || "CASH"} ·{" "}
                      {formatSafeDate(pay.paymentDate)}
                    </p>
                  </div>
                </div>
                {pay.notes && (
                  <p className="text-[11px] text-zinc-500 truncate">
                    {pay.notes}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[700px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Method</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Purchase Ref</th>
                <th className="pb-3">Notes</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <TableRowsSkeleton rows={6} cols={6} />
              ) : payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No supplier payments recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((pay, idx) => (
                  <tr key={pay.id || `sp-row-${idx}`} className="hover:bg-zinc-50/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                          <CreditCard className="h-4 w-4" />
                        </span>
                        <span className="text-[13px] font-semibold text-zinc-900">
                          {pay.paymentMethod || "CASH"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <p className="font-medium text-zinc-800">
                        {pay.supplier?.name || "—"}
                      </p>
                      {pay.supplier?.phone && (
                        <p className="text-[11px] text-zinc-400">
                          {pay.supplier.phone}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs font-mono text-zinc-700">
                      {getPaymentPurchaseRef(pay)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500 max-w-xs truncate">
                      {pay.notes || "—"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {formatSafeDate(pay.paymentDate)}
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-red-600 tabular-nums">
                      -৳
                      {(Number(pay.amount || 0) || 0).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && meta.total > 0 && (
          <PaginationControls
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setPageSize(nextLimit);
              setPage(1);
            }}
            itemLabel="supplier payments"
          />
        )}
      </div>
    </div>
  );
}
