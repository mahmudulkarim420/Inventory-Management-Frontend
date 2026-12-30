"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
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
  buildSaleInvoiceWhatsAppText,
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
  inventoryService,
  InventoryUnit,
  PaymentMethod,
  paymentService,
  SaleInvoice,
  saleService,
} from "@/services/backend";

interface DraftSaleItem {
  inventoryItemId: string;
  salePrice: string;
  quantity: string;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "BKASH",
  "NAGAD",
  "BANK",
  "CARD",
];

function getInvoiceStatus(sale: SaleInvoice): {
  label: "PAID" | "PARTIAL" | "UNPAID";
  className: string;
} {
  const paid = Number(sale.paidAmount || 0);
  const due = Number(sale.dueAmount || 0);
  if (due <= 0) {
    return { label: "PAID", className: "bg-[#E7F4ED] text-[#0D7A47]" };
  }
  if (paid > 0) {
    return { label: "PARTIAL", className: "bg-amber-50 text-amber-700" };
  }
  return { label: "UNPAID", className: "bg-red-50 text-red-700" };
}

interface SalesCacheEntry {
  sales: SaleInvoice[];
  meta: NormalizedPaginationMeta;
  customers: Customer[];
  availableUnits: InventoryUnit[];
}

function SalesPageContent() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialCustomerId = searchParams.get("customerId") ?? "";
  const createdSaleId = searchParams.get("created") ?? "";
  const [fetchedCreatedSale, setFetchedCreatedSale] =
    useState<SaleInvoice | null>(null);

  // Live backend + search filter state
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 250);
  const [customerFilter, setCustomerFilter] = useState(initialCustomerId);
  const [dueOnly, setDueOnly] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    startDate: "",
    endDate: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const initialCache = getQueryCache<SalesCacheEntry>(
    buildQueryCacheKey("sales", {
      page: 1,
      limit: 10,
      customerId: initialCustomerId || undefined,
    })
  );

  const [sales, setSales] = useState<SaleInvoice[]>(
    () => initialCache?.sales ?? []
  );

  useEffect(() => {
    if (!createdSaleId) return;
    let active = true;
    saleService
      .getById(createdSaleId)
      .then((res) => {
        if (active && res.data) setFetchedCreatedSale(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [createdSaleId]);

  const createdBannerSale = useMemo(() => {
    if (!createdSaleId) return null;
    return (
      sales.find((s) => s.id === createdSaleId) ??
      (fetchedCreatedSale?.id === createdSaleId ? fetchedCreatedSale : null)
    );
  }, [createdSaleId, sales, fetchedCreatedSale]);
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [customers, setCustomers] = useState<Customer[]>(
    () => initialCache?.customers ?? []
  );
  const [availableUnits, setAvailableUnits] = useState<InventoryUnit[]>(
    () => initialCache?.availableUnits ?? []
  );

  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create Multi-Item Sale Modal
  const [showForm, setShowForm] = useState(false);
  const [submittingSale, setSubmittingSale] = useState(false);
  const saleLockRef = useRef(false);
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [unitSearch, setUnitSearch] = useState("");
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [notes, setNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftSaleItem[]>([
    { inventoryItemId: "", salePrice: "", quantity: "1" },
  ]);

  // Quick "+ New Customer" inline sub-form inside New Sale Modal
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickCustName, setQuickCustName] = useState("");
  const [quickCustPhone, setQuickCustPhone] = useState("");
  const [quickCustEmail, setQuickCustEmail] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const quickCustLockRef = useRef(false);

  // View / Print Invoice Modal (GET /sales/:id)
  const [inspectedSale, setInspectedSale] = useState<SaleInvoice | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Dedicated Collect Due Modal (POST /payments)
  const [collectTarget, setCollectTarget] = useState<SaleInvoice | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>("CASH");
  const [collectNotes, setCollectNotes] = useState("");
  const [collecting, setCollecting] = useState(false);
  const collectLockRef = useRef(false);

  const dateBounds = useMemo(
    () => toDateRangeBounds(dateRange.startDate, dateRange.endDate),
    [dateRange.startDate, dateRange.endDate]
  );

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("sales", {
        page,
        limit: pageSize,
        customerId: customerFilter || undefined,
        dueOnly: dueOnly ? "true" : undefined,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedSearch || undefined,
      }),
    [page, pageSize, customerFilter, dueOnly, dateBounds, debouncedSearch]
  );

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [sal, cus, inv] = await Promise.all([
          saleService.getAll({
            customerId: customerFilter || undefined,
            dueOnly,
            startDate: dateBounds.startIso,
            endDate: dateBounds.endIso,
            search: debouncedSearch || undefined,
            page,
            limit: pageSize,
          }),
          customerService.getAll({ limit: 100 }),
          inventoryService.getAll({ status: "AVAILABLE", limit: 100 }),
        ]);
        const rawSales = Array.isArray(sal.data) ? sal.data : [];
        const resolved = resolvePaginatedList(
          rawSales,
          sal.meta,
          page,
          pageSize
        );
        const customerList = Array.isArray(cus.data) ? cus.data : [];
        const availList = Array.isArray(inv.data) ? inv.data : [];
        setError(null);
        setSales(resolved.items);
        setMeta(resolved.meta);
        setCustomers(customerList);
        setAvailableUnits(availList);
        setQueryCache<SalesCacheEntry>(cacheKey, {
          sales: resolved.items,
          meta: resolved.meta,
          customers: customerList,
          availableUnits: availList,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load sales."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      customerFilter,
      dueOnly,
      dateBounds,
      debouncedSearch,
      page,
      pageSize,
      cacheKey,
    ]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<SalesCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setSales(cached.sales);
        setMeta(cached.meta);
        setCustomers(cached.customers);
        setAvailableUnits(cached.availableUnits);
        setLoading(false);
      });
    }
    Promise.all([
      saleService.getAll({
        customerId: customerFilter || undefined,
        dueOnly,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
      customerService.getAll({ limit: 100 }),
      inventoryService.getAll({ status: "AVAILABLE", limit: 100 }),
    ])
      .then(([sal, cus, inv]) => {
        if (!active) return;
        const rawSales = Array.isArray(sal.data) ? sal.data : [];
        const resolved = resolvePaginatedList(
          rawSales,
          sal.meta,
          page,
          pageSize
        );
        const customerList = Array.isArray(cus.data) ? cus.data : [];
        const availList = Array.isArray(inv.data) ? inv.data : [];
        setError(null);
        setSales(resolved.items);
        setMeta(resolved.meta);
        setCustomers(customerList);
        setAvailableUnits(availList);
        setQueryCache<SalesCacheEntry>(cacheKey, {
          sales: resolved.items,
          meta: resolved.meta,
          customers: customerList,
          availableUnits: availList,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load sales."),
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
    dueOnly,
    dateBounds,
    debouncedSearch,
    page,
    pageSize,
    cacheKey,
  ]);

  const handleShareWhatsApp = async (sale: SaleInvoice) => {
    let target = sale;
    const hasNamedItems =
      Array.isArray(sale.items) &&
      sale.items.length > 0 &&
      sale.items.every((item) => Boolean(item.inventoryItem?.product?.name));
    if (!hasNamedItems) {
      try {
        const res = await saleService.getById(sale.id);
        if (res.data) target = res.data;
      } catch {
        // Fallback to row snapshot
      }
    }
    const text = buildSaleInvoiceWhatsAppText(target);
    openWhatsAppShare(target.customer?.phone ?? sale.customer?.phone, text);
  };

  const handleCopySummary = async (sale: SaleInvoice) => {
    try {
      await navigator.clipboard.writeText(buildSaleInvoiceWhatsAppText(sale));
      toast.success("Invoice summary copied to clipboard.");
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleInspect = async (id: string) => {
    setInspectedSale(null);
    setInspectLoading(true);
    try {
      const res = await saleService.getById(id);
      setInspectedSale(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load invoice details."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const openCollectDueModal = (sale: SaleInvoice) => {
    setCollectTarget(sale);
    setCollectAmount(String(Number(sale.dueAmount || 0)));
    setCollectMethod("CASH");
    setCollectNotes("");
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget || collectLockRef.current || collecting) return;
    const numericAmount = Number(collectAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Payment amount must be greater than 0.");
      return;
    }

    const target = collectTarget;
    collectLockRef.current = true;
    setCollecting(true);
    try {
      const res = await paymentService.create({
        saleId: target.id,
        amount: numericAmount,
        paymentMethod: collectMethod,
        notes: collectNotes.trim() || undefined,
      });
      const updatedInv = res.data?.updatedInvoice;
      setSales((prev) =>
        prev.map((s) =>
          s.id === target.id
            ? {
                ...s,
                paidAmount:
                  updatedInv?.paidAmount ??
                  Number(s.paidAmount || 0) + numericAmount,
                dueAmount:
                  updatedInv?.dueAmount ??
                  Math.max(0, Number(s.dueAmount || 0) - numericAmount),
              }
            : s
        )
      );
      toast.success(
        `Collected ৳${numericAmount.toFixed(2)} for ${target.invoiceNumber}.`
      );
      setCollectTarget(null);
      if (inspectedSale?.id === target.id) {
        void handleInspect(target.id);
      }
      void fetchAll(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to record payment."));
    } finally {
      collectLockRef.current = false;
      setCollecting(false);
    }
  };

  const handleQuickCreateCustomer = async () => {
    if (quickCustLockRef.current || creatingCustomer) return;
    if (quickCustName.trim().length < 2 || quickCustPhone.trim().length < 5) {
      toast.error("Enter customer name and valid phone number.");
      return;
    }
    quickCustLockRef.current = true;
    setCreatingCustomer(true);
    try {
      const res = await customerService.create({
        name: quickCustName.trim(),
        phone: quickCustPhone.trim(),
        email: quickCustEmail.trim() || undefined,
      });
      setCustomers((prev) => [res.data, ...prev]);
      setCustomerId(res.data.id);
      setQuickCustName("");
      setQuickCustPhone("");
      setQuickCustEmail("");
      setShowQuickCustomer(false);
      toast.success(`Added customer "${res.data.name}".`);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to add customer."));
    } finally {
      quickCustLockRef.current = false;
      setCreatingCustomer(false);
    }
  };

  const updateDraftItem = (idx: number, patch: Partial<DraftSaleItem>) => {
    setDraftItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const filteredModalUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    if (!q) return availableUnits;
    return availableUnits.filter(
      (u) =>
        (u.product?.name || "").toLowerCase().includes(q) ||
        (u.product?.category || "").toLowerCase().includes(q)
    );
  }, [availableUnits, unitSearch]);

  const getDraftRowQty = useCallback((item: DraftSaleItem) => {
    const parsed = Number(item.quantity);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, []);

  const draftSubTotal = useMemo(
    () =>
      draftItems.reduce(
        (sum, item) =>
          sum + (Number(item.salePrice) || 0) * getDraftRowQty(item),
        0
      ),
    [draftItems, getDraftRowQty]
  );
  const draftNetTotal = draftSubTotal;
  const draftDue = Math.max(0, draftNetTotal - (Number(paidAmount) || 0));

  const draftTotalCost = useMemo(
    () =>
      draftItems.reduce((sum, item) => {
        const found = availableUnits.find((u) => u.id === item.inventoryItemId);
        const unitAvgCost = found
          ? Number(
              found.avgCost ??
                found.averageCost ??
                found.product?.avgCost ??
                found.purchasePrice ??
                0
            )
          : 0;
        return sum + unitAvgCost * getDraftRowQty(item);
      }, 0),
    [draftItems, availableUnits, getDraftRowQty]
  );
  const draftProfit = draftNetTotal - draftTotalCost;

  const openNewSaleModal = () => {
    setShowQuickCustomer(false);
    setUnitSearch("");
    setDraftItems([{ inventoryItemId: "", salePrice: "", quantity: "1" }]);
    setPaidAmount("0");
    setPaymentMethod("CASH");
    setNotes("");
    setShowForm(true);
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saleLockRef.current || submittingSale) return;
    if (!customerId) {
      toast.error("Select or add a customer first.");
      return;
    }
    const requestedById = new Map<string, number>();
    const validItems: Array<{
      inventoryItemId: string;
      salePrice: number;
      quantity: number;
    }> = [];

    for (let idx = 0; idx < draftItems.length; idx++) {
      const row = draftItems[idx];
      const itemId = row.inventoryItemId.trim();
      const price = Number(row.salePrice);
      if (!itemId || !Number.isFinite(price) || price <= 0) continue;

      const unit = availableUnits.find((u) => u.id === itemId);
      const unitType = unit?.unit || unit?.product?.unit || "PCS";
      const availQty = Math.max(0, Number(unit?.quantity ?? 0));
      const qty = Number(row.quantity);

      if (unitType === "KG") {
        if (!Number.isFinite(qty) || qty < 0.001) {
          toast.error(
            `Quantity must be at least 0.001 KG for "${unit?.product?.name || "item"}".`
          );
          return;
        }
      } else if (!Number.isInteger(qty) || qty < 1) {
        toast.error(
          `Quantity must be a whole number of at least 1 PCS for "${unit?.product?.name || "item"}".`
        );
        return;
      }

      const nextRequested = (requestedById.get(itemId) ?? 0) + qty;
      if (nextRequested > availQty) {
        toast.error(
          `Requested quantity (${nextRequested} ${unitType}) exceeds available stock (${availQty} ${unitType}) for "${unit?.product?.name || "item"}".`
        );
        return;
      }

      requestedById.set(itemId, nextRequested);
      validItems.push({
        inventoryItemId: itemId,
        salePrice: price,
        quantity: qty,
      });
    }

    if (validItems.length === 0) {
      toast.error("Select at least one available item with a valid price.");
      return;
    }

    saleLockRef.current = true;
    setSubmittingSale(true);
    try {
      const res = await saleService.create({
        customerId,
        discount: 0,
        paidAmount: Number(paidAmount) || 0,
        paymentMethod,
        notes: notes.trim() || undefined,
        items: validItems,
      });
      const matchedCustomer = customers.find((c) => c.id === customerId);
      const soldQuantities = new Map<string, number>();
      for (const item of validItems) {
        soldQuantities.set(
          item.inventoryItemId,
          (soldQuantities.get(item.inventoryItemId) ?? 0) + item.quantity
        );
      }
      const createdSale: SaleInvoice = {
        ...res.data,
        _count: res.data._count ?? {
          items: res.data.items?.length ?? validItems.length,
        },
        customer: res.data.customer ?? matchedCustomer,
      };
      setSales((prev) => [createdSale, ...prev]);
      setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
      setPage(1);
      setSearchQuery("");
      setCustomerFilter("");
      setDueOnly(false);
      setDateRange({ startDate: "", endDate: "" });
      invalidateQueryCache("sales:");
      setAvailableUnits((prev) =>
        prev
          .map((u) => {
            const soldQty = soldQuantities.get(u.id);
            if (!soldQty) return u;
            const remaining = Math.max(0, Number(u.quantity ?? 0) - soldQty);
            return remaining > 0 ? { ...u, quantity: remaining } : null;
          })
          .filter((u): u is InventoryUnit => u !== null)
      );
      setShowForm(false);
      toast.success(`Created sale invoice ${res.data.invoiceNumber}.`);
      void fetchAll(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to create sale."));
    } finally {
      saleLockRef.current = false;
      setSubmittingSale(false);
    }
  };

  const visibleSales = sales;

  const stats = useMemo(() => {
    const revenue = visibleSales.reduce(
      (sum, s) => sum + Number(s.totalAmount || 0),
      0
    );
    const collected = visibleSales.reduce(
      (sum, s) => sum + Number(s.paidAmount || 0),
      0
    );
    const due = visibleSales.reduce(
      (sum, s) => sum + Number(s.dueAmount || 0),
      0
    );
    return {
      revenue,
      collected,
      due,
      count: meta.total > 0 ? meta.total : visibleSales.length,
    };
  }, [visibleSales, meta.total]);

  const inspectedTotalCost = useMemo(
    () =>
      (inspectedSale?.items || []).reduce(
        (sum, item) =>
          sum +
          Number(item.unitCost || 0) * Math.max(1, Number(item.quantity ?? 1)),
        0
      ),
    [inspectedSale]
  );

  return (
    <AppShell
      title="Sales"
      titleMuted="Invoices"
      subtitle="Create serialized sales, generate customer invoices, and track due balances"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            aria-label="Refresh sales"
            title="Refresh sales"
            className="inline-flex shrink-0 h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <Link
            href="/sales/new"
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>New Sale Invoice</span>
          </Link>
        </div>
      }
    >
      {createdBannerSale && (
        <div className="rounded-[20px] border border-emerald-200 bg-emerald-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckCircle2 className="h-4 w-4 text-[#0D7A47] shrink-0" />
            <div>
              <span className="font-semibold text-zinc-900">
                Sale Memo Saved
              </span>
              <span className="ml-1.5 text-zinc-600">
                {createdBannerSale.invoiceNumber} ·{" "}
                {createdBannerSale.customer?.name || "Customer"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleInspect(createdBannerSale.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Memo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareWhatsApp(createdBannerSale)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Share on WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFetchedCreatedSale(null);
                router.replace("/sales");
              }}
              aria-label="Dismiss"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchAll(false)}
        />
      )}

      {/* Dynamic KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-3.5 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-emerald-100/85">
            Total Sales Revenue
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.revenue} decimals={2} prefix="৳" />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Collected
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber
              value={stats.collected}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Customer Due
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber
              value={stats.due}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Invoices
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.count} />
          </div>
        </div>
      </div>

      {/* Create Multi-Item Sale Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="New Sale Invoice"
        subtitle="Select available serialized units to bill a customer"
        icon={<ArrowUpRight className="h-4 w-4" />}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateSale} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-zinc-600">
                  Customer
                </label>
                <button
                  type="button"
                  onClick={() => setShowQuickCustomer((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                >
                  <UserPlus className="h-3 w-3" />
                  <span>
                    {showQuickCustomer ? "Close Form" : "+ New Customer"}
                  </span>
                </button>
              </div>
              <SearchableSelect
                required
                value={customerId}
                onChange={setCustomerId}
                options={customers.map((c) => ({
                  value: c.id,
                  label: c.name,
                  sublabel: c.phone,
                }))}
                onSearch={async (q) => {
                  const res = await customerService.getAll({
                    search: q || undefined,
                    limit: 50,
                  });
                  const list = Array.isArray(res.data) ? res.data : [];
                  return list.map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: c.phone,
                  }));
                }}
                placeholder="Select customer..."
                searchPlaceholder="Search customer name or phone..."
                ariaLabel="Customer"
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
                placeholder="Delivery or payment note"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>

          {showQuickCustomer && (
            <div className="rounded-2xl border border-emerald-200/80 bg-[#F4FBF7] p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#0D7A47]">
                Quick Add Customer
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={quickCustName}
                  onChange={(e) => setQuickCustName(e.target.value)}
                  placeholder="Customer name"
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                />
                <input
                  type="text"
                  value={quickCustPhone}
                  onChange={(e) => setQuickCustPhone(e.target.value)}
                  placeholder="Phone number"
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                />
                <input
                  type="email"
                  value={quickCustEmail}
                  onChange={(e) => setQuickCustEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={creatingCustomer}
                  onClick={() => void handleQuickCreateCustomer()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
                >
                  {creatingCustomer && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  <span>
                    {creatingCustomer ? "Adding..." : "Save & Select Customer"}
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-700">
                Available Units ({availableUnits.length} in stock)
              </p>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-[#FAFBFB] px-3 py-1">
                  <Search className="h-3 w-3 text-zinc-400" />
                  <input
                    type="text"
                    value={unitSearch}
                    onChange={(e) => setUnitSearch(e.target.value)}
                    placeholder="Filter serial / part..."
                    className="w-32 bg-transparent text-[11px] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      { inventoryItemId: "", salePrice: "", quantity: "1" },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1 thin-scrollbar">
              {draftItems.map((item, idx) => {
                const selectedUnit = availableUnits.find(
                  (u) => u.id === item.inventoryItemId
                );
                const unitType =
                  selectedUnit?.unit || selectedUnit?.product?.unit || "PCS";
                const isKg = unitType === "KG";
                const availQty = Math.max(0, Number(selectedUnit?.quantity ?? 0));
                const rowQty = Math.max(0, Number(item.quantity) || 0);
                const unitCost = Number(
                  selectedUnit?.avgCost ??
                    selectedUnit?.averageCost ??
                    selectedUnit?.product?.avgCost ??
                    selectedUnit?.purchasePrice ??
                    0
                );
                const unitSalePrice = Number(item.salePrice) || 0;
                const lineTotal = unitSalePrice * rowQty;
                const lineMargin =
                  selectedUnit && unitSalePrice > 0
                    ? (unitSalePrice - unitCost) * rowQty
                    : 0;

                return (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[#F7F8FA] p-2.5 border border-zinc-200/60 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[1.5fr_0.65fr_0.85fr_auto] gap-2 items-center">
                      <SearchableSelect
                        required
                        value={item.inventoryItemId}
                        onChange={(nextId) => {
                          const chosen = availableUnits.find(
                            (u) => u.id === nextId
                          );
                          const chosenCost = chosen
                            ? Number(
                                chosen.avgCost ??
                                  chosen.averageCost ??
                                  chosen.product?.avgCost ??
                                  chosen.purchasePrice ??
                                  0
                              )
                            : 0;
                          updateDraftItem(idx, {
                            inventoryItemId: nextId,
                            quantity: "1",
                            ...(chosen && !item.salePrice
                              ? {
                                  salePrice: String(
                                    Math.round(chosenCost * 1.15)
                                  ),
                                }
                              : {}),
                          });
                        }}
                        options={filteredModalUnits.map((u) => {
                          const uQty = Math.max(0, Number(u.quantity ?? 0));
                          const uLabel = u.unit || u.product?.unit || "PCS";
                          const uAvgCost = Number(
                            u.avgCost ??
                              u.averageCost ??
                              u.product?.avgCost ??
                              u.purchasePrice ??
                              0
                          );
                          return {
                            value: u.id,
                            label: `${u.product?.name || "Item"} (${uQty} ${uLabel})`,
                            sublabel: `Avg Cost: ৳${uAvgCost.toFixed(2)} · Stock: ${uQty} ${uLabel}`,
                            keywords: `${u.product?.name || ""} ${u.product?.category || ""}`,
                          };
                        })}
                        onSearch={async (q) => {
                          const res = await inventoryService.getAll({
                            status: "AVAILABLE",
                            search: q || undefined,
                            limit: 50,
                          });
                          const list = Array.isArray(res.data) ? res.data : [];
                          return list.map((u) => {
                            const uQty = Math.max(0, Number(u.quantity ?? 0));
                            const uLabel = u.unit || u.product?.unit || "PCS";
                            const uAvgCost = Number(
                              u.avgCost ??
                                u.averageCost ??
                                u.product?.avgCost ??
                                u.purchasePrice ??
                                0
                            );
                            return {
                              value: u.id,
                              label: `${u.product?.name || "Item"} (${uQty} ${uLabel})`,
                              sublabel: `Avg Cost: ৳${uAvgCost.toFixed(2)} · Stock: ${uQty} ${uLabel}`,
                              keywords: `${u.product?.name || ""} ${u.product?.category || ""}`,
                            };
                          });
                        }}
                        placeholder="Select available product..."
                        searchPlaceholder="Search product..."
                        ariaLabel="Available inventory item"
                      />

                      <div className="min-w-0 flex items-center rounded-xl border border-zinc-200 bg-white focus-within:border-[#0D7A47] overflow-hidden">
                        <input
                          type="number"
                          min={isKg ? 0.001 : 1}
                          max={availQty > 0 ? availQty : undefined}
                          step={isKg ? "0.001" : "1"}
                          value={item.quantity}
                          onChange={(e) =>
                            updateDraftItem(idx, { quantity: e.target.value })
                          }
                          placeholder={isKg ? "1.5" : "1"}
                          aria-label="Sale Quantity"
                          title={`Quantity (max ${availQty} ${unitType} available)`}
                          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs font-semibold text-zinc-900 outline-none tabular-nums"
                        />
                        {selectedUnit && (
                          <span className="shrink-0 bg-zinc-100 border-l border-zinc-200 px-2 py-2 text-[10px] font-semibold text-zinc-600">
                            {unitType}
                          </span>
                        )}
                      </div>

                      <input
                        type="number"
                        required
                        min={1}
                        step="0.01"
                        value={item.salePrice}
                        onChange={(e) =>
                          updateDraftItem(idx, { salePrice: e.target.value })
                        }
                        placeholder="Unit Price (৳)"
                        aria-label="Unit Sale Price"
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                      />

                      {draftItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="Remove item row"
                          className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {selectedUnit && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-zinc-500">
                        <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span className="rounded-full bg-[#E7F4ED] px-2 py-0.5 text-[10.5px] font-semibold text-[#0D7A47]">
                            Avg Cost: ৳{unitCost.toFixed(2)} • Stock:{" "}
                            {availQty} {unitType}
                          </span>
                        </div>
                        {unitSalePrice > 0 && (
                          <div className="flex items-center gap-2 tabular-nums">
                            <span>
                              {rowQty} {unitType} × ৳{unitSalePrice.toFixed(2)} ={" "}
                              <strong className="text-zinc-800">
                                ৳
                                {lineTotal.toLocaleString("en-US", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </strong>
                            </span>
                            <span
                              className={`font-medium ${
                                lineMargin >= 0
                                  ? "text-[#0D7A47]"
                                  : "text-red-600"
                              }`}
                            >
                              (Est. Margin ৳{lineMargin.toFixed(2)})
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-zinc-600">
                  Paid Amount (৳)
                </label>
                {draftNetTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setPaidAmount(String(draftNetTotal))}
                    className="text-[10.5px] font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                  >
                    Full Pay
                  </button>
                )}
              </div>
              <input
                type="number"
                min={0}
                max={draftNetTotal}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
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
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-zinc-500 tabular-nums">
              <span>
                SubTotal:{" "}
                <strong className="text-zinc-800">
                  ৳{draftSubTotal.toFixed(2)}
                </strong>
              </span>
              <span>
                Total:{" "}
                <strong className="text-zinc-900">
                  ৳{draftNetTotal.toFixed(2)}
                </strong>
              </span>
              <span>
                Due:{" "}
                <strong className="text-amber-600">
                  ৳{draftDue.toFixed(2)}
                </strong>
              </span>
              {draftTotalCost > 0 && (
                <span className="rounded-full bg-[#E7F4ED] px-2 py-0.5 text-[11px] font-semibold text-[#0D7A47]">
                  Est. Margin: ৳{draftProfit.toFixed(2)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-full px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingSale}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
              >
                {submittingSale && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>{submittingSale ? "Creating..." : "Create Sale"}</span>
              </button>
            </div>
          </div>
        </form>
      </AnimatedModal>

      {/* Collect Due Payment Modal (POST /payments) */}
      <AnimatedModal
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        title="Collect Due Payment"
        subtitle={
          collectTarget
            ? `${collectTarget.invoiceNumber} · ${collectTarget.customer?.name || "Customer"}`
            : ""
        }
        icon={<CreditCard className="h-4 w-4" />}
        maxWidthClass="max-w-md"
      >
        {collectTarget && (
          <form onSubmit={handleCollectDue} className="space-y-3.5 text-xs">
            <div className="rounded-2xl bg-[#F8F9FA] p-3.5 flex items-center justify-between">
              <div>
                <p className="text-zinc-400">Invoice Total</p>
                <p className="font-semibold text-zinc-900 text-sm tabular-nums">
                  ৳{Number(collectTarget.totalAmount).toFixed(2)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-zinc-400">Remaining Due</p>
                <p className="font-bold text-amber-600 text-sm tabular-nums">
                  ৳{Number(collectTarget.dueAmount).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-zinc-600 mb-1">
                  Payment Amount (৳)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={Number(collectTarget.dueAmount)}
                  step="0.01"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
                />
              </div>
              <div>
                <label className="block font-medium text-zinc-600 mb-1">
                  Method
                </label>
                <select
                  value={collectMethod}
                  onChange={(e) =>
                    setCollectMethod(e.target.value as PaymentMethod)
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-zinc-600 mb-1">
                Notes (optional)
              </label>
              <input
                type="text"
                value={collectNotes}
                onChange={(e) => setCollectNotes(e.target.value)}
                placeholder="Payment reference or note"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="rounded-full px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={collecting}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
              >
                {collecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{collecting ? "Recording..." : "Record Payment"}</span>
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      {/* View / Print Invoice Modal (GET /sales/:id) */}
      <AnimatedModal
        open={Boolean(inspectedSale) || inspectLoading}
        onClose={() => setInspectedSale(null)}
        title={inspectedSale?.invoiceNumber || "Invoice Details"}
        subtitle="AKE Enterprise · Customer Sales & Warranty Invoice"
        icon={<ArrowUpRight className="h-4 w-4" />}
        maxWidthClass="max-w-2xl"
      >
        {inspectLoading && !inspectedSale ? (
          <p className="py-8 text-center text-sm text-zinc-400">
            Loading invoice details...
          </p>
        ) : inspectedSale ? (
          <div className="space-y-4 text-xs">
            {/* Printable Shop & Invoice Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-[#F8F9FA] p-4">
              <div className="space-y-1">
                <p className="text-[13px] font-bold text-[#0D7A47]">
                  AKE Enterprise Computer Parts &amp; Hardware
                </p>
                <p className="font-mono text-xs font-semibold text-zinc-900">
                  {inspectedSale.invoiceNumber}
                </p>
                <p className="text-zinc-500 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>
                    {new Date(inspectedSale.saleDate).toLocaleString()}
                  </span>
                </p>
              </div>
              <div className="text-left sm:text-right space-y-1">
                <p className="text-zinc-400 flex sm:justify-end items-center gap-1">
                  <UserCheck className="h-3 w-3" />
                  <span>Billed To</span>
                </p>
                <p className="font-semibold text-zinc-900 text-[13px]">
                  {inspectedSale.customer?.name}
                </p>
                {inspectedSale.customer?.phone && (
                  <p className="text-zinc-500">
                    {inspectedSale.customer.phone}
                  </p>
                )}
                {inspectedSale.customer?.address && (
                  <p className="text-zinc-400">
                    {inspectedSale.customer.address}
                  </p>
                )}
              </div>
            </div>

            {/* Itemized List */}
            <div className="space-y-2">
              <p className="font-semibold text-zinc-700 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0D7A47]" />
                <span>Sold Items ({inspectedSale.items?.length ?? 0})</span>
              </p>
              <div className="max-h-52 overflow-y-auto space-y-2 thin-scrollbar">
                {(inspectedSale.items || []).map((item) => {
                  const unit = item.inventoryItem;
                  const qty = Number(item.quantity ?? 1);
                  const unitLabel =
                    item.unit || unit?.unit || unit?.product?.unit || "PCS";
                  const unitPrice = Number(item.salePrice || 0);
                  const lineTotal = unitPrice * qty;
                  const unitCost = Number(
                    item.unitCost ?? unit?.purchasePrice ?? 0
                  );
                  const lineCost = unitCost * qty;
                  const estMargin = lineTotal - lineCost;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900">
                          {unit?.product?.name || "Inventory Item"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-zinc-500 tabular-nums">
                            Unit Cost ৳{unitCost.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <p className="font-semibold text-zinc-900">
                          ৳
                          {lineTotal.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </p>
                        <p className="text-[10.5px] text-zinc-500">
                          {qty} {unitLabel} × ৳{unitPrice.toFixed(2)} = ৳
                          {lineTotal.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </p>
                        <p
                          className={`text-[10.5px] font-medium ${
                            estMargin >= 0 ? "text-[#0D7A47]" : "text-red-600"
                          }`}
                        >
                          Est. Margin ৳{estMargin.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="rounded-2xl border border-zinc-200/80 p-3.5 space-y-1.5 tabular-nums">
              <div className="flex justify-between text-zinc-500">
                <span>Subtotal</span>
                <span>৳{Number(inspectedSale.subTotal).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-semibold text-zinc-900 border-t border-zinc-100 pt-1.5">
                <span>Net Total</span>
                <span>৳{Number(inspectedSale.totalAmount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#0D7A47] font-semibold">
                <span>Paid</span>
                <span>৳{Number(inspectedSale.paidAmount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-amber-600 font-semibold">
                <span>Balance Due</span>
                <span>৳{Number(inspectedSale.dueAmount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#0D7A47] font-semibold border-t border-zinc-100 pt-1.5">
                <span>Invoice Profit</span>
                <span>
                  ৳
                  {(
                    Number(inspectedSale.totalAmount) - inspectedTotalCost
                  ).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment History */}
            {inspectedSale.payments && inspectedSale.payments.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-zinc-700">Payment History</p>
                <div className="space-y-1.5 max-h-32 overflow-y-auto thin-scrollbar">
                  {inspectedSale.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3 py-2"
                    >
                      <span className="text-zinc-600">
                        {pay.paymentMethod} ·{" "}
                        {new Date(pay.paymentDate).toLocaleDateString()}
                        {pay.notes ? ` · ${pay.notes}` : ""}
                      </span>
                      <span className="font-semibold text-[#0D7A47] tabular-nums">
                        +৳{Number(pay.amount).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 print:hidden">
              {Number(inspectedSale.dueAmount) > 0 ? (
                <button
                  type="button"
                  onClick={() => openCollectDueModal(inspectedSale)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Collect Due</span>
                </button>
              ) : (
                <span className="rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47]">
                  Paid in Full
                </span>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySummary(inspectedSale)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Summary</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareWhatsApp(inspectedSale)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Share on WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Invoice</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Sales List + Server-Side & Search Filters */}
      <div className="gsap-bento-card bento-card p-4 sm:p-6">
        <div className="pb-4 border-b border-zinc-100 space-y-2">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            {/* Compact Search Bar */}
            <SearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                setPage(1);
              }}
              searching={searchQuery.trim() !== debouncedSearch}
              placeholder="Search..."
              ariaLabel="Search invoice, customer, phone"
              className="min-w-0 flex-1 sm:flex-initial sm:w-56 py-1.5 sm:py-2"
            />

            {/* Compact Icon Controls on Mobile (< sm), Labeled Controls on Desktop (sm+) */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="relative sm:hidden">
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

              <div className="hidden sm:block sm:w-44">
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

              <button
                type="button"
                onClick={() => {
                  setDueOnly((prev) => !prev);
                  setPage(1);
                }}
                aria-label="Due Only"
                title="Due Only"
                className={`flex h-8 w-8 sm:h-auto sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full sm:px-3 sm:py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  dueOnly
                    ? "bg-amber-500 text-white"
                    : "bg-[#F5F6F8] border border-zinc-200/80 sm:border-0 text-zinc-600 hover:text-zinc-900"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline whitespace-nowrap">
                  Due Only
                </span>
              </button>

              <DateRangeFilter
                value={dateRange}
                onChange={(next) => {
                  setDateRange(next);
                  setPage(1);
                }}
              />
            </div>
          </div>

          {customerFilter && (
            <div className="flex sm:hidden flex-wrap items-center gap-1.5">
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
            </div>
          )}
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <MobileRowsSkeleton count={5} />
          ) : visibleSales.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No sales invoices match your filters.
            </p>
          ) : (
            visibleSales.map((s) => {
              const totalUnitsRaw =
                s.totalUnits !== undefined
                  ? Number(s.totalUnits)
                  : s.items && s.items.length > 0
                    ? s.items.reduce(
                        (sum, item) => sum + Number(item.quantity ?? 0),
                        0
                      )
                    : (s._count?.items ?? 0);
              const unitCount = Number(totalUnitsRaw.toFixed(3));
              const status = getInvoiceStatus(s);
              const due = Number(s.dueAmount || 0);
              return (
                <div
                  key={s.id}
                  onClick={() => void handleInspect(s.id)}
                  className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-[13px] font-semibold text-zinc-900 truncate">
                          {s.invoiceNumber}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {s.customer?.name || s.customerId} · {unitCount}{" "}
                        {unitCount === 1 ? "unit" : "units"} ·{" "}
                        {new Date(s.saleDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ৳{Number(s.totalAmount).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-amber-600 tabular-nums">
                        ৳{due.toFixed(2)} due
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {due > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCollectDueModal(s);
                        }}
                        className="rounded-full bg-amber-500 px-3 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 cursor-pointer"
                      >
                        Collect Due
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleInspect(s.id);
                      }}
                      className="rounded-full bg-white border border-zinc-200 px-3 py-1 text-[11px] font-semibold text-zinc-700 cursor-pointer"
                    >
                      View / Print
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop/Tablet Table (sm+) */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3">Units</th>
                <th className="pb-3">Date</th>
                <th className="pb-3">Status</th>
                <th className="pb-3">Paid / Due</th>
                <th className="pb-3 text-right">Total</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <TableRowsSkeleton rows={6} cols={8} />
              ) : visibleSales.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No sales invoices match your filters.
                  </td>
                </tr>
              ) : (
                visibleSales.map((s) => {
                  const totalUnitsRaw =
                    s.totalUnits !== undefined
                      ? Number(s.totalUnits)
                      : s.items && s.items.length > 0
                        ? s.items.reduce(
                            (sum, item) => sum + Number(item.quantity ?? 0),
                            0
                          )
                        : (s._count?.items ?? 0);
                  const unitCount = Number(totalUnitsRaw.toFixed(3));
                  const status = getInvoiceStatus(s);
                  const due = Number(s.dueAmount || 0);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => void handleInspect(s.id)}
                      className="hover:bg-zinc-50/70 cursor-pointer"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                            <ArrowUpRight className="h-4 w-4" />
                          </span>
                          <span className="text-[13px] font-semibold text-zinc-900">
                            {s.invoiceNumber}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-600">
                        <p className="font-medium text-zinc-800">
                          {s.customer?.name || s.customerId}
                        </p>
                        {s.customer?.phone && (
                          <p className="text-[11px] text-zinc-400">
                            {s.customer.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-zinc-700">
                        {unitCount} {unitCount === 1 ? "unit" : "units"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-500">
                        {new Date(s.saleDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs tabular-nums">
                        <span className="text-[#0D7A47] font-semibold">
                          ৳{Number(s.paidAmount).toFixed(2)}
                        </span>{" "}
                        /{" "}
                        <span className="text-amber-600">
                          ৳{due.toFixed(2)} due
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ৳
                        {Number(s.totalAmount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td
                        className="py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {due > 0 && (
                            <button
                              type="button"
                              onClick={() => openCollectDueModal(s)}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 cursor-pointer"
                            >
                              <CreditCard className="h-3 w-3" />
                              <span>Collect Due</span>
                            </button>
                          )}
                          <Link
                            href={`/sales/new?editId=${encodeURIComponent(s.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Edit ${s.invoiceNumber}`}
                            title="Edit sale"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleShareWhatsApp(s)}
                            aria-label={`Share ${s.invoiceNumber} on WhatsApp`}
                            title="Share on WhatsApp"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleInspect(s.id)}
                            aria-label={`View and print ${s.invoiceNumber}`}
                            title="View / Print Invoice"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-[#E7F4ED] hover:text-[#0D7A47] transition-colors cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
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
            itemLabel="invoices"
          />
        )}
      </div>
    </AppShell>
  );
}

export default function SalesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F6F8]" />}>
      <SalesPageContent />
    </Suspense>
  );
}
