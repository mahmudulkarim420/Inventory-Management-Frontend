"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Banknote,
  Calendar,
  CreditCard,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Smartphone,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SupplierPaymentsTab } from "@/components/payments/SupplierPaymentsTab";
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
  Customer,
  customerService,
  PaymentMethod,
  PaymentRecord,
  paymentService,
  SaleInvoice,
  saleService,
} from "@/services/backend";

const PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "BKASH",
  "NAGAD",
  "BANK",
  "CARD",
];

function getPaymentTypeInfo(notes?: string | null): {
  typeLabel: "Initial Sale Payment" | "Due Collection";
  badgeClass: string;
  customNote: string | null;
} {
  const raw = notes?.trim() || "";
  const isInitial = raw.toLowerCase() === "initial payment at time of sale";
  return {
    typeLabel: isInitial ? "Initial Sale Payment" : "Due Collection",
    badgeClass: isInitial
      ? "bg-blue-50 text-blue-700"
      : "bg-[#E7F4ED] text-[#0D7A47]",
    customNote: raw && !isInitial ? raw : null,
  };
}

interface PaymentsCacheEntry {
  payments: PaymentRecord[];
  meta: NormalizedPaginationMeta;
  dueSales: SaleInvoice[];
  customers: Customer[];
}

function PaymentsPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialCustomerId = searchParams.get("customerId") ?? "";
  const initialTab =
    searchParams.get("tab") === "suppliers" ? "suppliers" : "customers";
  const [activeTab, setActiveTab] = useState<"customers" | "suppliers">(
    initialTab
  );
  const [supplierOpenSignal, setSupplierOpenSignal] = useState(0);
  const [supplierRefreshSignal, setSupplierRefreshSignal] = useState(0);

  // Filters
  const [customerFilter, setCustomerFilter] = useState(initialCustomerId);
  const [invoiceQuery, setInvoiceQuery] = useState("");
  const debouncedInvoiceQuery = useDebouncedValue(invoiceQuery.trim(), 250);
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    startDate: "",
    endDate: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const initialCache = getQueryCache<PaymentsCacheEntry>(
    buildQueryCacheKey("payments", {
      page: 1,
      limit: 10,
      customerId: initialCustomerId || undefined,
    })
  );

  const [payments, setPayments] = useState<PaymentRecord[]>(
    () => initialCache?.payments ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [dueSales, setDueSales] = useState<SaleInvoice[]>(
    () => initialCache?.dueSales ?? []
  );
  const [customers, setCustomers] = useState<Customer[]>(
    () => initialCache?.customers ?? []
  );

  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Multi-step Record Payment Modal
  const [showForm, setShowForm] = useState(false);
  const [modalCustomerId, setModalCustomerId] = useState("");
  const [saleId, setSaleId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  // Invoice Detail / Print Modal (GET /sales/:id)
  const [inspectedSale, setInspectedSale] = useState<SaleInvoice | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const dateBounds = useMemo(
    () => toDateRangeBounds(dateRange.startDate, dateRange.endDate),
    [dateRange.startDate, dateRange.endDate]
  );

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("payments", {
        page,
        limit: pageSize,
        customerId: customerFilter || undefined,
        paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedInvoiceQuery || undefined,
      }),
    [
      page,
      pageSize,
      customerFilter,
      methodFilter,
      dateBounds,
      debouncedInvoiceQuery,
    ]
  );

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [pay, sal, cus] = await Promise.all([
          paymentService.getAll({
            customerId: customerFilter || undefined,
            paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
            startDate: dateBounds.startIso,
            endDate: dateBounds.endIso,
            search: debouncedInvoiceQuery || undefined,
            page,
            limit: pageSize,
          }),
          saleService.getAll({ dueOnly: true, limit: 100 }),
          customerService.getAll({ limit: 100 }),
        ]);
        const rawPayments = Array.isArray(pay.data) ? pay.data : [];
        const resolved = resolvePaginatedList(
          rawPayments,
          pay.meta,
          page,
          pageSize
        );
        const dueList = Array.isArray(sal.data) ? sal.data : [];
        const customerList = Array.isArray(cus.data) ? cus.data : [];
        setError(null);
        setPayments(resolved.items);
        setMeta(resolved.meta);
        setDueSales(dueList);
        setCustomers(customerList);
        setQueryCache<PaymentsCacheEntry>(cacheKey, {
          payments: resolved.items,
          meta: resolved.meta,
          dueSales: dueList,
          customers: customerList,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load payments."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      customerFilter,
      methodFilter,
      dateBounds,
      debouncedInvoiceQuery,
      page,
      pageSize,
      cacheKey,
    ]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<PaymentsCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setPayments(cached.payments);
        setMeta(cached.meta);
        setDueSales(cached.dueSales);
        setCustomers(cached.customers);
        setLoading(false);
      });
    }
    Promise.all([
      paymentService.getAll({
        customerId: customerFilter || undefined,
        paymentMethod: methodFilter !== "ALL" ? methodFilter : undefined,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedInvoiceQuery || undefined,
        page,
        limit: pageSize,
      }),
      saleService.getAll({ dueOnly: true, limit: 100 }),
      customerService.getAll({ limit: 100 }),
    ])
      .then(([pay, sal, cus]) => {
        if (!active) return;
        const rawPayments = Array.isArray(pay.data) ? pay.data : [];
        const resolved = resolvePaginatedList(
          rawPayments,
          pay.meta,
          page,
          pageSize
        );
        const dueList = Array.isArray(sal.data) ? sal.data : [];
        const customerList = Array.isArray(cus.data) ? cus.data : [];
        setError(null);
        setPayments(resolved.items);
        setMeta(resolved.meta);
        setDueSales(dueList);
        setCustomers(customerList);
        setQueryCache<PaymentsCacheEntry>(cacheKey, {
          payments: resolved.items,
          meta: resolved.meta,
          dueSales: dueList,
          customers: customerList,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load payments."),
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    customerFilter,
    methodFilter,
    dateBounds,
    debouncedInvoiceQuery,
    page,
    pageSize,
    cacheKey,
  ]);

  // Prioritize customers with pending dues for Step 1 of Record Payment modal
  const customersWithDueSummary = useMemo(() => {
    const dueMap = new Map<string, { count: number; totalDue: number }>();
    for (const s of dueSales) {
      const prev = dueMap.get(s.customerId) ?? { count: 0, totalDue: 0 };
      dueMap.set(s.customerId, {
        count: prev.count + 1,
        totalDue: prev.totalDue + Number(s.dueAmount || 0),
      });
    }
    return [...customers]
      .map((c) => ({
        ...c,
        dueInfo: dueMap.get(c.id),
      }))
      .sort((a, b) => (b.dueInfo?.totalDue ?? 0) - (a.dueInfo?.totalDue ?? 0));
  }, [customers, dueSales]);

  const modalDueSales = useMemo(() => {
    if (!modalCustomerId) return dueSales;
    return dueSales.filter((s) => s.customerId === modalCustomerId);
  }, [dueSales, modalCustomerId]);

  const ALL_UNPAID_FIFO = "__ALL_FIFO__";
  const isBulkFifo = Boolean(modalCustomerId) && saleId === ALL_UNPAID_FIFO;
  const combinedCustomerDue = useMemo(
    () =>
      modalDueSales.reduce((sum, s) => sum + Number(s.dueAmount || 0), 0),
    [modalDueSales]
  );

  const selectedDueSale = dueSales.find((s) => s.id === saleId);
  const maxDue = isBulkFifo
    ? combinedCustomerDue
    : selectedDueSale
      ? Number(selectedDueSale.dueAmount)
      : undefined;

  const openRecordModal = () => {
    const targetCust = customerFilter || "";
    setModalCustomerId(targetCust);
    const candidateSales = targetCust
      ? dueSales.filter((s) => s.customerId === targetCust)
      : dueSales;
    if (targetCust && candidateSales.length > 0) {
      const total = candidateSales.reduce(
        (sum, s) => sum + Number(s.dueAmount || 0),
        0
      );
      setSaleId(ALL_UNPAID_FIFO);
      setAmount(String(total));
    } else if (candidateSales.length === 1) {
      setSaleId(candidateSales[0].id);
      setAmount(String(Number(candidateSales[0].dueAmount)));
    } else {
      setSaleId("");
      setAmount("");
    }
    setPaymentMethod("CASH");
    setNotes("");
    setShowForm(true);
  };

  const handleModalCustomerChange = (nextCustId: string) => {
    setModalCustomerId(nextCustId);
    const matches = nextCustId
      ? dueSales.filter((s) => s.customerId === nextCustId)
      : dueSales;
    if (nextCustId && matches.length > 0) {
      const total = matches.reduce(
        (sum, s) => sum + Number(s.dueAmount || 0),
        0
      );
      setSaleId(ALL_UNPAID_FIFO);
      setAmount(String(total));
    } else if (matches.length === 1) {
      setSaleId(matches[0].id);
      setAmount(String(Number(matches[0].dueAmount)));
    } else {
      setSaleId("");
      setAmount("");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    if (!saleId) {
      toast.error("Please select an invoice or All Unpaid Bills mode.");
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Payment amount must be greater than 0.");
      return;
    }
    if (maxDue !== undefined && numericAmount > maxDue) {
      toast.error(`Amount cannot exceed remaining due (৳${maxDue.toFixed(2)}).`);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      if (isBulkFifo && modalCustomerId) {
        await paymentService.createBulk({
          customerId: modalCustomerId,
          amount: numericAmount,
          paymentMethod,
          notes: notes.trim() || undefined,
        });
        toast.success(
          `Recorded ৳${numericAmount.toLocaleString("en-US", {
            minimumFractionDigits: 2,
          })} across unpaid bills (FIFO).`
        );
      } else {
        const res = await paymentService.create({
          saleId,
          amount: numericAmount,
          paymentMethod,
          notes: notes.trim() || undefined,
        });
        const updatedInv = res.data?.updatedInvoice;
        const targetSale = dueSales.find((s) => s.id === saleId);
        const matchedCustomer = customers.find(
          (c) => c.id === (targetSale?.customerId || updatedInv?.customerId)
        );
        if (res.data?.payment) {
          const enrichedPayment: PaymentRecord = {
            ...res.data.payment,
            sale: res.data.payment.sale ?? updatedInv ?? targetSale,
            customer: res.data.payment.customer ?? matchedCustomer,
          };
          setPayments((prev) => [enrichedPayment, ...prev]);
          setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
        }
        if (updatedInv) {
          setDueSales((prev) =>
            Number(updatedInv.dueAmount || 0) <= 0
              ? prev.filter((s) => s.id !== updatedInv.id)
              : prev.map((s) => (s.id === updatedInv.id ? updatedInv : s))
          );
        }
        toast.success(
          `Payment recorded for ${updatedInv?.invoiceNumber || "invoice"}.`
        );
      }
      setPage(1);
      setInvoiceQuery("");
      setCustomerFilter("");
      setMethodFilter("ALL");
      setDateRange({ startDate: "", endDate: "" });
      invalidateQueryCache("payments:");
      invalidateQueryCache("sales:");
      invalidateQueryCache("customers:");
      invalidateQueryCache("dashboard:");
      setShowForm(false);
      void fetchAll(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to record payment."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleInspectSale = async (targetSaleId: string) => {
    setInspectedSale(null);
    setInspectLoading(true);
    try {
      const res = await saleService.getById(targetSaleId);
      setInspectedSale(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load invoice details."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const filteredPayments = payments;

  const stats = useMemo(() => {
    let totalCollected = 0;
    let cashTotal = 0;
    let digitalTotal = 0;

    for (const p of filteredPayments) {
      const amt = Number(p.amount || 0);
      totalCollected += amt;
      if (p.paymentMethod === "CASH") {
        cashTotal += amt;
      } else {
        digitalTotal += amt;
      }
    }

    const totalDue = dueSales.reduce(
      (sum, s) => sum + Number(s.dueAmount || 0),
      0
    );

    return {
      totalCollected,
      cashTotal,
      digitalTotal,
      count: meta.total > 0 ? meta.total : filteredPayments.length,
      totalDue,
      dueInvoiceCount: dueSales.length,
    };
  }, [filteredPayments, dueSales, meta.total]);

  return (
    <AppShell
      title="Payments"
      titleMuted="Ledger"
      subtitle="Track customer receivables (inflow) and supplier payables (outflow)"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeTab === "suppliers") {
                setSupplierRefreshSignal((n) => n + 1);
              } else {
                void fetchAll(false);
              }
            }}
            aria-label="Refresh payments"
            title="Refresh payments"
            className="inline-flex shrink-0 h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeTab === "suppliers") {
                setSupplierOpenSignal((n) => n + 1);
              } else {
                openRecordModal();
              }
            }}
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>
              {activeTab === "suppliers"
                ? "Record Supplier Payment"
                : "Record Payment"}
            </span>
          </button>
        </div>
      }
    >
      {/* Two-Tab Toggle: Customer Receivables vs Supplier Payables */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-full bg-white border border-zinc-200/80 p-1 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <button
            type="button"
            onClick={() => setActiveTab("customers")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "customers"
                ? "bg-[#0D7A47] text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Customer Payments (Receivables / Inflow)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("suppliers")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "suppliers"
                ? "bg-[#0D7A47] text-white"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Supplier Payments (Payables / Outflow)
          </button>
        </div>
      </div>

      {activeTab === "suppliers" ? (
        <SupplierPaymentsTab
          openSignal={supplierOpenSignal}
          refreshSignal={supplierRefreshSignal}
        />
      ) : (
        <>
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchAll(false)}
        />
      )}

      {/* Dynamic KPI Strip (4 Cards incl. Cash vs Digital Breakdown) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-3.5 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-emerald-100/85">
            Payments Collected
          </p>
          <div className="mt-1 sm:mt-1.5 text-[18px] sm:text-[26px] font-bold">
            <AnimatedNumber
              value={stats.totalCollected}
              decimals={2}
              prefix="৳"
            />
          </div>
        </div>

        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Transactions
          </p>
          <div className="mt-1 sm:mt-1.5 text-[18px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.count} />
          </div>
        </div>

        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400 leading-tight">
            Pending Customer Due ({stats.dueInvoiceCount}{" "}
            {stats.dueInvoiceCount === 1 ? "invoice" : "invoices"})
          </p>
          <div className="mt-1 sm:mt-1.5 text-[18px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber
              value={stats.totalDue}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>

        <div className="gsap-bento-card bento-card p-3.5 sm:p-5 flex flex-col justify-between gap-2">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Cash vs Digital
          </p>
          <div className="space-y-1.5 text-[11px] sm:text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 font-medium">
                <Banknote className="h-3.5 w-3.5 text-[#0D7A47]" />
                <span>Cash</span>
              </span>
              <span className="font-semibold text-zinc-900">
                ৳
                {stats.cashTotal.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 font-medium">
                <Smartphone className="h-3.5 w-3.5 text-blue-600" />
                <span>Digital</span>
              </span>
              <span className="font-semibold text-zinc-900">
                ৳
                {stats.digitalTotal.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Step-by-Step Record Payment Modal (Due Invoices Only) */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Record Customer Payment"
        subtitle="Settle due balance on an unpaid or partial invoice"
        icon={<CreditCard className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          {/* Step 1: Select Customer */}
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Step 1 · Customer (with pending dues prioritized)
            </label>
            <SearchableSelect
              value={modalCustomerId}
              onChange={handleModalCustomerChange}
              options={customersWithDueSummary.map((c) => ({
                value: c.id,
                label: `${c.name} (${c.phone})`,
                sublabel: c.dueInfo
                  ? `Due: ৳${c.dueInfo.totalDue.toLocaleString("en-US", { minimumFractionDigits: 2 })}`
                  : "No Due",
              }))}
              emptyOptionLabel="All Customers with Pending Dues"
              placeholder="All Customers with Pending Dues"
              searchPlaceholder="Search customer name or phone..."
              ariaLabel="Customer"
            />
            {modalCustomerId && (
              <div className="mt-2 rounded-xl bg-amber-50/80 border border-amber-200/80 px-3 py-2 text-xs flex items-center justify-between">
                <span className="text-amber-800 font-medium">
                  {modalDueSales.length} unpaid{" "}
                  {modalDueSales.length === 1 ? "bill" : "bills"}
                </span>
                <span className="font-bold text-amber-700 tabular-nums">
                  Total Due: ৳
                  {combinedCustomerDue.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            )}
          </div>

          {/* Step 2: Invoice / Allocation Mode */}
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Step 2 · Invoice / Allocation Mode
            </label>
            <select
              required
              value={saleId}
              onChange={(e) => {
                const id = e.target.value;
                setSaleId(id);
                if (id === ALL_UNPAID_FIFO) {
                  setAmount(String(combinedCustomerDue));
                } else {
                  const found = dueSales.find((s) => s.id === id);
                  if (found) setAmount(String(Number(found.dueAmount)));
                }
              }}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            >
              {modalCustomerId && modalDueSales.length > 0 ? (
                <option value={ALL_UNPAID_FIFO}>
                  All Unpaid Bills (Total Due — Auto FIFO)
                </option>
              ) : (
                <option value="">
                  {modalDueSales.length === 0
                    ? "No pending due invoices for selection"
                    : "Select due invoice..."}
                </option>
              )}
              {modalDueSales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.invoiceNumber} — Due: ৳
                  {Number(s.dueAmount).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}{" "}
                  ({s.customer?.name || "Customer"})
                </option>
              ))}
            </select>
          </div>

          {/* Step 3: Amount, Method & Notes */}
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
                {PAYMENT_METHODS.map((m) => (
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
              → {isBulkFifo ? "Remaining Total Due" : "Remaining Invoice Due"}: ৳
              {Math.max(0, maxDue - Number(amount)).toLocaleString("en-US", {
                minimumFractionDigits: 2,
              })}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. bKash TrxID or cash counter receipt"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            />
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
              disabled={dueSales.length === 0 || submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Saving..." : "Save Payment"}</span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Invoice Detail / Print Modal (GET /sales/:id) */}
      <AnimatedModal
        open={Boolean(inspectedSale) || inspectLoading}
        onClose={() => setInspectedSale(null)}
        title={inspectedSale?.invoiceNumber || "Invoice Details"}
        subtitle="Bill breakdown, items & payment history"
        icon={<ArrowUpRight className="h-4 w-4" />}
        maxWidthClass="max-w-xl"
      >
        {inspectLoading && !inspectedSale ? (
          <p className="py-8 text-center text-sm text-zinc-400">
            Loading invoice details...
          </p>
        ) : inspectedSale ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-2xl bg-[#F8F9FA] p-3.5">
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <UserCheck className="h-3 w-3" />
                  <span>Customer</span>
                </p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {inspectedSale.customer?.name}
                </p>
                {inspectedSale.customer?.phone && (
                  <p className="text-[11px] text-zinc-500">
                    {inspectedSale.customer.phone}
                  </p>
                )}
              </div>
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>Sale Date</span>
                </p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {new Date(inspectedSale.saleDate).toLocaleDateString()}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">Paid / Due</p>
                <p className="mt-0.5 font-semibold text-[#0D7A47] tabular-nums">
                  ৳{Number(inspectedSale.paidAmount).toFixed(2)}
                </p>
                <p className="text-[11px] font-semibold text-amber-600 tabular-nums">
                  Due ৳{Number(inspectedSale.dueAmount).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-44 overflow-y-auto thin-scrollbar">
              <p className="font-semibold text-zinc-700">
                Sold Units ({inspectedSale.items?.length ?? 0})
              </p>
              {(inspectedSale.items || []).map((item) => {
                const qty = Math.max(1, Number(item.quantity ?? 1));
                const unitPrice = Number(item.salePrice || 0);
                const lineTotal = unitPrice * qty;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {item.inventoryItem?.product?.name || "Inventory Item"}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {qty}{" "}
                        {item.unit ||
                          item.inventoryItem?.unit ||
                          item.inventoryItem?.product?.unit ||
                          "PCS"}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="font-semibold text-zinc-900 block">
                        ৳{lineTotal.toFixed(2)}
                      </span>
                      <span className="text-[10.5px] text-zinc-500 block">
                        {qty} × ৳{unitPrice.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
              <Link
                href={`/sales/${inspectedSale.id}`}
                onClick={() => setInspectedSale(null)}
                className="inline-flex items-center gap-1 font-semibold text-[#0D7A47] hover:underline"
              >
                <span>Open Full Invoice Page</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 font-semibold text-white hover:bg-[#096138] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Invoice</span>
              </button>
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Payments List + Filters */}
      <div className="gsap-bento-card bento-card p-4 sm:p-6">
        <div className="pb-4 border-b border-zinc-100 space-y-2">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <SearchInput
                value={invoiceQuery}
                onChange={(val) => {
                  setInvoiceQuery(val);
                  setPage(1);
                }}
                searching={invoiceQuery.trim() !== debouncedInvoiceQuery}
                placeholder="Search INV-..."
                ariaLabel="Search by Invoice number"
                className="min-w-0 flex-1 sm:flex-initial sm:w-60 py-1.5 sm:py-2"
              />

              {/* Mobile Icon-Only Filters (< sm) */}
              <div className="flex sm:hidden shrink-0 items-center gap-1.5">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      customerFilter
                        ? "bg-[#E7F4ED] border-[#0D7A47]/30 text-[#0D7A47]"
                        : "bg-[#F5F6F8] border-zinc-200/80 text-zinc-600"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                  </div>
                  {customerFilter && (
                    <span className="pointer-events-none absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0D7A47] ring-2 ring-white" />
                  )}
                  <select
                    value={customerFilter}
                    onChange={(e) => {
                      setCustomerFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by customer"
                    title="Filter by customer"
                    className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                  >
                    <option value="">All Customers</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <div
                    aria-hidden="true"
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      methodFilter !== "ALL"
                        ? "bg-[#E7F4ED] border-[#0D7A47]/30 text-[#0D7A47]"
                        : "bg-[#F5F6F8] border-zinc-200/80 text-zinc-600"
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                  </div>
                  {methodFilter !== "ALL" && (
                    <span className="pointer-events-none absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0D7A47] ring-2 ring-white" />
                  )}
                  <select
                    value={methodFilter}
                    onChange={(e) => {
                      setMethodFilter(e.target.value as "ALL" | PaymentMethod);
                      setPage(1);
                    }}
                    aria-label="Filter by payment method"
                    title="Filter by payment method"
                    className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                  >
                    <option value="ALL">All Methods</option>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Desktop Customer Select (sm+) */}
              <div className="hidden sm:block sm:w-48 shrink-0">
                <SearchableSelect
                  variant="filter"
                  value={customerFilter}
                  onChange={(val) => {
                    setCustomerFilter(val);
                    setPage(1);
                  }}
                  options={customers.map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: c.phone,
                  }))}
                  emptyOptionLabel="All Customers"
                  placeholder="All Customers"
                  searchPlaceholder="Search customer..."
                  ariaLabel="Filter by customer"
                />
              </div>
            </div>

            {/* Desktop Method Pills (sm+) */}
            <div className="hidden sm:flex flex-wrap items-center gap-1">
              {(["ALL", ...PAYMENT_METHODS] as const).map((m) => (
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

          {(customerFilter || methodFilter !== "ALL") && (
            <div className="flex sm:hidden flex-wrap items-center gap-1.5">
              {customerFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerFilter("");
                    setPage(1);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-0.5 text-[11px] font-medium text-[#0D7A47] cursor-pointer"
                >
                  <span>
                    {customers.find((c) => c.id === customerFilter)?.name ||
                      "Customer"}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}
              {methodFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => {
                    setMethodFilter("ALL");
                    setPage(1);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-0.5 text-[11px] font-medium text-[#0D7A47] cursor-pointer"
                >
                  <span>{methodFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <MobileRowsSkeleton count={5} />
          ) : filteredPayments.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No payments match your filters.
            </p>
          ) : (
            filteredPayments.map((pay) => {
              const typeInfo = getPaymentTypeInfo(pay.notes);
              return (
                <div
                  key={pay.id}
                  className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => void handleInspectSale(pay.saleId)}
                        className="font-mono text-[13px] font-semibold text-[#0D7A47] hover:underline truncate cursor-pointer"
                      >
                        {pay.sale?.invoiceNumber ||
                          (pay.saleId ?? pay.sale?.id ?? "").slice(0, 8) ||
                          "N/A"}
                      </button>
                      <p className="text-[11px] text-zinc-600 truncate mt-0.5">
                        {pay.customer?.name || "Customer"}
                        {pay.customer?.phone ? ` · ${pay.customer.phone}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-semibold text-[#0D7A47] tabular-nums">
                        +৳
                        {Number(pay.amount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {pay.paymentMethod} ·{" "}
                        {new Date(pay.paymentDate).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${typeInfo.badgeClass}`}
                    >
                      {typeInfo.typeLabel}
                    </span>
                    {typeInfo.customNote && (
                      <span className="text-[11px] text-zinc-500 truncate">
                        {typeInfo.customNote}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop/Tablet Table (sm+) */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[740px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Method</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Notes / Type</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <TableRowsSkeleton rows={6} cols={6} />
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No payments match your filters.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((pay) => {
                  const typeInfo = getPaymentTypeInfo(pay.notes);
                  return (
                    <tr key={pay.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47]">
                            <CreditCard className="h-4 w-4" />
                          </span>
                          <span className="text-[13px] font-semibold text-zinc-900">
                            {pay.paymentMethod}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-medium text-zinc-800">
                          {pay.customer?.name || "—"}
                        </p>
                        {pay.customer?.phone && (
                          <p className="text-[11px] text-zinc-400">
                            {pay.customer.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <button
                          type="button"
                          onClick={() => void handleInspectSale(pay.saleId)}
                          className="font-mono font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                        >
                          {pay.sale?.invoiceNumber ||
                            (pay.saleId ?? pay.sale?.id ?? "").slice(0, 8) ||
                            "N/A"}
                        </button>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${typeInfo.badgeClass}`}
                        >
                          {typeInfo.typeLabel}
                        </span>
                        {typeInfo.customNote && (
                          <p className="text-[11px] text-zinc-500 mt-0.5 max-w-xs truncate">
                            {typeInfo.customNote}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-500">
                        {new Date(pay.paymentDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 text-right text-[13px] font-semibold text-[#0D7A47] tabular-nums">
                        +৳
                        {Number(pay.amount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  );
                })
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
            itemLabel="payments"
          />
        )}
      </div>
        </>
      )}
    </AppShell>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F6F8]" />}>
      <PaymentsPageContent />
    </Suspense>
  );
}
