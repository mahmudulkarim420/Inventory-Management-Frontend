"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Sparkles,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  DraftPurchaseItem,
  EMPTY_PURCHASE_ITEM,
  getDraftPurchaseTotal,
  getDraftPurchaseUnitCount,
  PurchaseItemList,
  validateDraftPurchaseItems,
} from "@/components/purchases/PurchaseItemList";
import { PurchasePaymentSection } from "@/components/purchases/PurchasePaymentSection";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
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
  buildPurchaseInvoiceWhatsAppText,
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
  PaymentMethod,
  Product,
  productService,
  PurchaseOrder,
  purchaseService,
  Supplier,
  supplierPaymentService,
  supplierService,
} from "@/services/backend";

interface PurchasesCacheEntry {
  purchases: PurchaseOrder[];
  meta: NormalizedPaginationMeta;
  suppliers: Supplier[];
  products: Product[];
}

const SUPPLIER_PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "BANK",
  "BKASH",
  "NAGAD",
];

function getOrderNumbers(p: PurchaseOrder) {
  const total = Number(p.totalAmount || 0);
  const paid =
    p.paidAmount !== undefined && p.paidAmount !== null
      ? Number(p.paidAmount)
      : 0;
  const due =
    p.dueAmount !== undefined && p.dueAmount !== null
      ? Number(p.dueAmount)
      : Math.max(0, total - paid);
  const status =
    p.status || (total > 0 && paid >= total ? "PAID" : paid > 0 ? "PARTIAL" : "UNPAID");
  return { total, paid, due, status };
}

function PurchasesPageContent() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialSupplierId = searchParams.get("supplierId") ?? "";
  const createdPurchaseId = searchParams.get("created") ?? "";
  const [fetchedCreatedPurchase, setFetchedCreatedPurchase] =
    useState<PurchaseOrder | null>(null);

  // Live backend filter state
  const [supplierFilter, setSupplierFilter] = useState(initialSupplierId);
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    startDate: "",
    endDate: "",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 250);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const initialCache = getQueryCache<PurchasesCacheEntry>(
    buildQueryCacheKey("purchases", {
      page: 1,
      limit: 10,
      supplierId: initialSupplierId || undefined,
    })
  );

  const [purchases, setPurchases] = useState<PurchaseOrder[]>(
    () => initialCache?.purchases ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(
    () => initialCache?.suppliers ?? []
  );
  const [products, setProducts] = useState<Product[]>(
    () => initialCache?.products ?? []
  );

  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create Purchase Modal
  const [showForm, setShowForm] = useState(Boolean(initialSupplierId));
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>([
    { ...EMPTY_PURCHASE_ITEM },
  ]);

  // Pay Due Modal
  const [payTarget, setPayTarget] = useState<PurchaseOrder | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payDate, setPayDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [payNotes, setPayNotes] = useState("");
  const [paying, setPaying] = useState(false);
  const payLockRef = useRef(false);

  // Purchase Voucher Detail Modal
  const [inspectedPurchase, setInspectedPurchase] =
    useState<PurchaseOrder | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  useEffect(() => {
    if (!createdPurchaseId) return;
    let active = true;
    purchaseService
      .getById(createdPurchaseId)
      .then((res) => {
        if (active && res.data) setFetchedCreatedPurchase(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [createdPurchaseId]);

  const createdBannerPurchase = useMemo(() => {
    if (!createdPurchaseId) return null;
    return (
      purchases.find((p) => p.id === createdPurchaseId) ??
      (fetchedCreatedPurchase?.id === createdPurchaseId
        ? fetchedCreatedPurchase
        : null)
    );
  }, [createdPurchaseId, purchases, fetchedCreatedPurchase]);

  const dateBounds = useMemo(
    () => toDateRangeBounds(dateRange.startDate, dateRange.endDate),
    [dateRange.startDate, dateRange.endDate]
  );

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("purchases", {
        page,
        limit: pageSize,
        supplierId: supplierFilter || undefined,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedSearch || undefined,
      }),
    [page, pageSize, supplierFilter, dateBounds, debouncedSearch]
  );

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [pur, sup, prod] = await Promise.all([
          purchaseService.getAll({
            supplierId: supplierFilter || undefined,
            startDate: dateBounds.startIso,
            endDate: dateBounds.endIso,
            search: debouncedSearch || undefined,
            page,
            limit: pageSize,
          }),
          supplierService.getAll({ limit: 100 }),
          productService.getAll({ limit: 100 }),
        ]);
        const rawList = Array.isArray(pur.data) ? pur.data : [];
        const resolved = resolvePaginatedList(
          rawList,
          pur.meta,
          page,
          pageSize
        );
        const supplierList = Array.isArray(sup.data) ? sup.data : [];
        const productList = Array.isArray(prod.data) ? prod.data : [];
        setError(null);
        setPurchases(resolved.items);
        setMeta(resolved.meta);
        setSuppliers(supplierList);
        setProducts(productList);
        setQueryCache<PurchasesCacheEntry>(cacheKey, {
          purchases: resolved.items,
          meta: resolved.meta,
          suppliers: supplierList,
          products: productList,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load purchases."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supplierFilter, dateBounds, debouncedSearch, page, pageSize, cacheKey]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<PurchasesCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setPurchases(cached.purchases);
        setMeta(cached.meta);
        setSuppliers(cached.suppliers);
        setProducts(cached.products);
        setLoading(false);
      });
    }
    Promise.all([
      purchaseService.getAll({
        supplierId: supplierFilter || undefined,
        startDate: dateBounds.startIso,
        endDate: dateBounds.endIso,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
      supplierService.getAll({ limit: 100 }),
      productService.getAll({ limit: 100 }),
    ])
      .then(([pur, sup, prod]) => {
        if (!active) return;
        const rawList = Array.isArray(pur.data) ? pur.data : [];
        const resolved = resolvePaginatedList(
          rawList,
          pur.meta,
          page,
          pageSize
        );
        const supplierList = Array.isArray(sup.data) ? sup.data : [];
        const productList = Array.isArray(prod.data) ? prod.data : [];
        setError(null);
        setPurchases(resolved.items);
        setMeta(resolved.meta);
        setSuppliers(supplierList);
        setProducts(productList);
        setQueryCache<PurchasesCacheEntry>(cacheKey, {
          purchases: resolved.items,
          meta: resolved.meta,
          suppliers: supplierList,
          products: productList,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load purchases."),
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [supplierFilter, dateBounds, debouncedSearch, page, pageSize, cacheKey]);

  const handleShareWhatsApp = async (purchase: PurchaseOrder) => {
    let target = purchase;
    const hasCompleteItems =
      Array.isArray(purchase.items) &&
      purchase.items.length > 0 &&
      purchase.items.every((item) => {
        const rec = item as unknown as Record<string, unknown>;
        const inv = rec.inventoryItem as Record<string, unknown> | undefined;
        const hasName = Boolean(item.product?.name || rec.productName);
        const price = Number(
          rec.purchasePrice ??
            rec.unitPrice ??
            rec.unitCost ??
            rec.cost ??
            inv?.purchasePrice ??
            inv?.unitCost ??
            0
        );
        return hasName && price > 0;
      });
    if (!hasCompleteItems) {
      try {
        const res = await purchaseService.getById(purchase.id);
        if (res.data) target = res.data;
      } catch {
        // Fallback to row snapshot
      }
    }
    const phone =
      target.supplier?.phone ??
      purchase.supplier?.phone ??
      suppliers.find((s) => s.id === target.supplierId)?.phone;
    const text = buildPurchaseInvoiceWhatsAppText(target);
    openWhatsAppShare(phone, text);
  };

  const handleCopySummary = async (purchase: PurchaseOrder) => {
    try {
      await navigator.clipboard.writeText(
        buildPurchaseInvoiceWhatsAppText(purchase)
      );
      toast.success("Purchase summary copied to clipboard.");
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleInspect = async (id: string) => {
    setInspectedPurchase(null);
    setInspectLoading(true);
    try {
      const res = await purchaseService.getById(id);
      setInspectedPurchase(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load purchase details."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const openPayDueModal = (order: PurchaseOrder) => {
    const { due } = getOrderNumbers(order);
    setPayTarget(order);
    setPayAmount(due > 0 ? String(due) : "");
    setPayMethod("CASH");
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayNotes("");
  };

  const handlePayDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget || payLockRef.current || paying) return;
    const { due } = getOrderNumbers(payTarget);
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }
    if (amt > due) {
      toast.error(
        `Amount cannot exceed remaining due (৳${due.toLocaleString("en-US", { minimumFractionDigits: 2 })}).`
      );
      return;
    }

    payLockRef.current = true;
    setPaying(true);
    try {
      await supplierPaymentService.create({
        purchaseId: payTarget.id,
        amount: amt,
        paymentMethod: payMethod,
        paymentDate: payDate
          ? new Date(`${payDate}T12:00:00.000Z`).toISOString()
          : undefined,
        notes: payNotes.trim() || undefined,
      });
      toast.success(
        `Paid ৳${amt.toLocaleString("en-US", { minimumFractionDigits: 2 })} to ${
          payTarget.supplier?.name || "supplier"
        }.`
      );
      setPayTarget(null);
      if (inspectedPurchase?.id === payTarget.id) {
        void handleInspect(payTarget.id);
      }
      void fetchAll(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to record payment."));
    } finally {
      payLockRef.current = false;
      setPaying(false);
    }
  };

  const updateDraftItem = (
    idx: number,
    patch: Partial<DraftPurchaseItem>
  ) => {
    setDraftItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleDuplicateRow = (idx: number) => {
    const source = draftItems[idx];
    if (!source) return;
    const cloned: DraftPurchaseItem = {
      productId: source.productId,
      quantity: source.quantity,
      purchasePrice: source.purchasePrice,
    };
    setDraftItems((prev) => [
      ...prev.slice(0, idx + 1),
      cloned,
      ...prev.slice(idx + 1),
    ]);
  };

  const handleAutoInvoiceNumber = () => {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let suffix = "";
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setInvoiceNumber(`PUR-${today}-${suffix}`);
  };

  const openCreateModal = () => {
    if (!supplierId && supplierFilter) {
      setSupplierId(supplierFilter);
    }
    setInvoiceNumber("");
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setPaidAmount("0");
    setPaymentMethod("CASH");
    const defaultProdId = products[0]?.id || "";
    setDraftItems([{ ...EMPTY_PURCHASE_ITEM, productId: defaultProdId }]);
    setShowForm(true);
  };

  const draftTotal = useMemo(
    () => getDraftPurchaseTotal(draftItems),
    [draftItems]
  );

  const draftUnitCount = useMemo(
    () => getDraftPurchaseUnitCount(draftItems),
    [draftItems]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    if (!supplierId) {
      toast.error("Select a supplier first.");
      return;
    }

    const validation = validateDraftPurchaseItems(draftItems, products);
    if (!validation.valid) {
      toast.error(validation.error || "Please check purchase items.");
      return;
    }

    const numericPaid = Math.max(0, Number(paidAmount) || 0);
    if (numericPaid > draftTotal) {
      toast.error("Paid amount cannot exceed Order Total.");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await purchaseService.create({
        supplierId,
        invoiceNumber: invoiceNumber.trim() || undefined,
        purchaseDate: purchaseDate
          ? new Date(`${purchaseDate}T12:00:00.000Z`).toISOString()
          : undefined,
        paidAmount: numericPaid,
        paymentMethod,
        items: validation.cleaned,
      });
      const matchedSupplier = suppliers.find((s) => s.id === supplierId);
      const savedUnitCount = validation.cleaned.reduce(
        (sum, item) => sum + item.quantity,
        0
      );
      const createdOrder: PurchaseOrder = {
        ...res.data,
        _count: res.data._count ?? { items: validation.cleaned.length },
        supplier: res.data.supplier ?? matchedSupplier,
      };
      setPurchases((prev) => [createdOrder, ...prev]);
      setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
      setInvoiceNumber("");
      setPaidAmount("0");
      setPage(1);
      setSearchQuery("");
      setSupplierFilter("");
      setDateRange({ startDate: "", endDate: "" });
      invalidateQueryCache("purchases:");
      setDraftItems([
        { ...EMPTY_PURCHASE_ITEM, productId: products[0]?.id || "" },
      ]);
      setShowForm(false);
      toast.success(
        `Purchase recorded (${savedUnitCount} unit${
          savedUnitCount === 1 ? "" : "s"
        } added to stock).`
      );
      void fetchAll(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to save purchase."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const stats = useMemo(() => {
    const totalSpend = purchases.reduce(
      (sum, p) => sum + Number(p.totalAmount || 0),
      0
    );
    const totalPaid = purchases.reduce(
      (sum, p) => sum + getOrderNumbers(p).paid,
      0
    );
    const totalDue = purchases.reduce(
      (sum, p) => sum + getOrderNumbers(p).due,
      0
    );
    return {
      totalSpend,
      totalPaid,
      totalDue,
    };
  }, [purchases]);

  return (
    <AppShell
      title="Purchases"
      titleMuted="Inbound"
      subtitle="Record supplier purchases, quantity stock intake, and supplier due payments"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            aria-label="Refresh purchases"
            title="Refresh purchases"
            className="inline-flex shrink-0 h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <Link
            href="/purchases/new"
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>New Purchase</span>
          </Link>
        </div>
      }
    >
      {createdBannerPurchase && (
        <div className="rounded-[20px] border border-emerald-200 bg-emerald-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckCircle2 className="h-4 w-4 text-[#0D7A47] shrink-0" />
            <div>
              <span className="font-semibold text-zinc-900">
                Purchase Memo Saved
              </span>
              <span className="ml-1.5 text-zinc-600">
                {createdBannerPurchase.invoiceNumber || "Memo"} ·{" "}
                {createdBannerPurchase.supplier?.name || "Supplier"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleInspect(createdBannerPurchase.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Memo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareWhatsApp(createdBannerPurchase)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Share on WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFetchedCreatedPurchase(null);
                router.replace("/purchases");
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

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Total Purchase Spend
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold">
            <AnimatedNumber
              value={stats.totalSpend}
              decimals={2}
              prefix="৳"
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Total Paid to Suppliers
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber value={stats.totalPaid} decimals={2} prefix="৳" />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Total Supplier Due
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber value={stats.totalDue} decimals={2} prefix="৳" />
          </div>
        </div>
      </div>

      {/* Create Multi-Item Purchase Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Record Purchase Order"
        subtitle="Add quantity-based stock items and optional upfront payment"
        icon={<ArrowDownLeft className="h-4 w-4" />}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Supplier
              </label>
              <SearchableSelect
                required
                value={supplierId}
                onChange={setSupplierId}
                options={suppliers.map((s) => ({
                  value: s.id,
                  label: s.name,
                  sublabel: s.phone,
                  keywords: `${s.name} ${s.phone}`,
                }))}
                onSearch={async (q) => {
                  const res = await supplierService.getAll({
                    search: q || undefined,
                    limit: 50,
                  });
                  const list = Array.isArray(res.data) ? res.data : [];
                  return list.map((s) => ({
                    value: s.id,
                    label: s.name,
                    sublabel: s.phone,
                    keywords: `${s.name} ${s.phone}`,
                  }));
                }}
                placeholder="Select supplier..."
                searchPlaceholder="Search supplier name or phone..."
                ariaLabel="Supplier"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Supplier Invoice # (optional)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="PUR-20261220-A1B2"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#0D7A47]"
                />
                <button
                  type="button"
                  onClick={handleAutoInvoiceNumber}
                  title="Auto-generate invoice number"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-[#E7F4ED] px-2.5 py-2 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Auto</span>
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Purchase Date
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#0D7A47]"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-700">
                Purchase Items ({draftItems.length} rows · {draftUnitCount}{" "}
                {draftUnitCount === 1 ? "unit" : "units"})
              </p>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    {
                      ...EMPTY_PURCHASE_ITEM,
                      productId: products[0]?.id || "",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Row</span>
              </button>
            </div>

            <PurchaseItemList
              items={draftItems}
              products={products}
              maxHeightClass="max-h-60"
              onUpdateItem={updateDraftItem}
              onDuplicateRow={handleDuplicateRow}
              onRemoveRow={(idx) =>
                setDraftItems((prev) => prev.filter((_, i) => i !== idx))
              }
            />
          </div>

          <PurchasePaymentSection
            orderTotal={draftTotal}
            paidAmount={paidAmount}
            paymentMethod={paymentMethod}
            onPaidAmountChange={setPaidAmount}
            onPaymentMethodChange={setPaymentMethod}
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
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
                  ? `Saving ${draftUnitCount} ${
                      draftUnitCount === 1 ? "unit" : "units"
                    }...`
                  : "Save Purchase"}
              </span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Quick Pay Supplier Due Modal */}
      <AnimatedModal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Pay Supplier Due"
        subtitle={
          payTarget
            ? `${payTarget.invoiceNumber || "Purchase"} · ${
                payTarget.supplier?.name || "Supplier"
              }`
            : undefined
        }
        icon={<Wallet className="h-4 w-4" />}
        maxWidthClass="max-w-md"
      >
        {payTarget && (
          <form onSubmit={handlePayDue} className="space-y-4">
            <div className="rounded-2xl bg-[#F7F8FA] p-3.5 flex items-center justify-between text-xs">
              <span className="text-zinc-500">Remaining Due</span>
              <span className="font-bold text-amber-600 text-sm tabular-nums">
                ৳
                {getOrderNumbers(payTarget).due.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-zinc-600 mb-1">
                  Amount (৳)
                </span>
                <input
                  type="number"
                  required
                  min={0.01}
                  max={getOrderNumbers(payTarget).due}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-[#0D7A47] focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-zinc-600 mb-1">
                  Payment Method
                </span>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as PaymentMethod)
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
                >
                  {SUPPLIER_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-zinc-600 mb-1">
                Payment Date
              </span>
              <input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-zinc-600 mb-1">
                Notes (optional)
              </span>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Transaction reference or note"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paying}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
              >
                {paying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{paying ? "Recording..." : "Record Payment"}</span>
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      {/* Purchase Voucher Detail Modal */}
      <AnimatedModal
        open={Boolean(inspectedPurchase) || inspectLoading}
        onClose={() => setInspectedPurchase(null)}
        title={
          inspectedPurchase?.invoiceNumber?.trim() || "Internal / No Ref"
        }
        subtitle={
          inspectedPurchase?.supplier?.name || "Loading purchase voucher..."
        }
        icon={<ArrowDownLeft className="h-4 w-4" />}
        maxWidthClass="max-w-xl"
      >
        {inspectLoading && !inspectedPurchase ? (
          <p className="py-8 text-center text-sm text-zinc-400">
            Loading purchase voucher details...
          </p>
        ) : inspectedPurchase ? (
          <div className="space-y-4 text-xs">
            {(() => {
              const nums = getOrderNumbers(inspectedPurchase);
              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#F7F8FA] p-4">
                    <div className="space-y-1">
                      <p className="text-zinc-400 flex items-center gap-1">
                        <Building2 className="h-3 w-3" />
                        <span>Supplier Details</span>
                      </p>
                      <p className="font-semibold text-zinc-900 text-[13px]">
                        {inspectedPurchase.supplier?.name || "—"}
                      </p>
                      {inspectedPurchase.supplier?.phone && (
                        <p className="text-zinc-500">
                          {inspectedPurchase.supplier.phone}
                        </p>
                      )}
                      {inspectedPurchase.supplier?.address && (
                        <p className="text-zinc-400">
                          {inspectedPurchase.supplier.address}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-zinc-400 flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <span>Voucher Info</span>
                        </p>
                        <PurchaseStatusBadge status={nums.status} />
                      </div>
                      <p className="text-zinc-700">
                        Invoice:{" "}
                        <strong className="font-semibold text-zinc-900">
                          {inspectedPurchase.invoiceNumber?.trim() ||
                            "Internal / No Ref"}
                        </strong>
                      </p>
                      <p className="text-zinc-700">
                        Date:{" "}
                        <strong className="font-semibold text-zinc-900">
                          {new Date(
                            inspectedPurchase.purchaseDate
                          ).toLocaleDateString()}
                        </strong>
                      </p>
                      {inspectedPurchase.createdBy?.name && (
                        <p className="text-zinc-500 flex items-center gap-1">
                          <UserCheck className="h-3 w-3" />
                          <span>
                            Recorded By: {inspectedPurchase.createdBy.name}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-xl bg-[#F8F9FA] p-3">
                      <p className="text-[10.5px] text-zinc-400">Total</p>
                      <p className="font-bold text-zinc-900 text-sm tabular-nums mt-0.5">
                        ৳
                        {nums.total.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#E7F4ED]/60 p-3">
                      <p className="text-[10.5px] text-zinc-500">Paid</p>
                      <p className="font-bold text-[#0D7A47] text-sm tabular-nums mt-0.5">
                        ৳
                        {nums.paid.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3">
                      <p className="text-[10.5px] text-amber-700">Due</p>
                      <p className="font-bold text-amber-600 text-sm tabular-nums mt-0.5">
                        ৳
                        {nums.due.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                  </div>

                  {nums.due > 0 && (
                    <button
                      type="button"
                      onClick={() => openPayDueModal(inspectedPurchase)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>Pay Remaining Due</span>
                    </button>
                  )}
                </>
              );
            })()}

            {inspectedPurchase.notes && (
              <p className="rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-zinc-600">
                <strong className="font-semibold text-zinc-800">Notes:</strong>{" "}
                {inspectedPurchase.notes}
              </p>
            )}

            <div className="space-y-2">
              <p className="font-semibold text-zinc-700 flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-[#0D7A47]" />
                <span>
                  Items Received ({inspectedPurchase.items?.length ?? 0})
                </span>
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto thin-scrollbar pr-1">
                {(inspectedPurchase.items || []).map((unit) => {
                  const unitQty = Number(unit.quantity ?? 0);
                  const unitLabel = unit.unit || unit.product?.unit || "PCS";
                  const unitCost = Number(unit.purchasePrice || 0);
                  return (
                    <div
                      key={unit.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 truncate">
                          {unit.product?.name || "Inventory Item"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-zinc-500 tabular-nums">
                            {unitQty} {unitLabel} × ৳{unitCost.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <span className="font-semibold text-zinc-900">
                          ৳
                          {(unitCost * unitQty).toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {inspectedPurchase.payments &&
              inspectedPurchase.payments.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-zinc-100">
                  <p className="font-semibold text-zinc-700">
                    Payment History ({inspectedPurchase.payments.length})
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto thin-scrollbar pr-1">
                    {inspectedPurchase.payments.map((pay) => (
                      <div
                        key={pay.id}
                        className="flex items-center justify-between rounded-xl bg-[#F7F8FA] px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold text-zinc-800">
                            {pay.paymentMethod}
                          </span>
                          <span className="ml-2 text-zinc-400">
                            {new Date(pay.paymentDate).toLocaleDateString()}
                          </span>
                        </div>
                        <span className="font-semibold text-[#0D7A47] tabular-nums">
                          ৳
                          {Number(pay.amount).toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Modal Action Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Memo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopySummary(inspectedPurchase)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Summary</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareWhatsApp(inspectedPurchase)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#15803D] cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Share on WhatsApp</span>
              </button>
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Purchases List + Server-Side Filters */}
      <div className="gsap-bento-card bento-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <SearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                setPage(1);
              }}
              searching={searchQuery.trim() !== debouncedSearch}
              placeholder="Search invoice or supplier..."
              className="min-w-0 flex-1 sm:max-w-[230px] py-1 sm:py-1.5"
            />
            <div className="w-[140px] sm:w-44 shrink-0">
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

          <DateRangeFilter
            value={dateRange}
            onChange={(next) => {
              setDateRange(next);
              setPage(1);
            }}
          />
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <MobileRowsSkeleton count={5} />
          ) : purchases.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No purchase orders match your filters.
            </p>
          ) : (
            purchases.map((p) => {
              const { total, paid, due, status } = getOrderNumbers(p);
              return (
                <div
                  key={p.id}
                  onClick={() => void handleInspect(p.id)}
                  className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 cursor-pointer space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-zinc-900 truncate">
                        {p.invoiceNumber?.trim() || "Internal / No Ref"}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {p.supplier?.name || p.supplierId} ·{" "}
                        {new Date(p.purchaseDate).toLocaleDateString()}
                      </p>
                    </div>
                    <PurchaseStatusBadge status={status} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums pt-1 border-t border-zinc-200/60">
                    <div>
                      <span className="text-zinc-400">Total: </span>
                      <strong className="text-zinc-900">
                        ৳{total.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </strong>
                      <span className="ml-2 text-zinc-400">Paid: </span>
                      <strong className="text-[#0D7A47]">
                        ৳{paid.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                    {due > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openPayDueModal(p);
                        }}
                        className="rounded-full bg-[#0D7A47] px-2.5 py-1 text-[10.5px] font-semibold text-white cursor-pointer"
                      >
                        Pay Due
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop/Tablet Table (sm+) */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Total</th>
                <th className="pb-3 text-right">Paid</th>
                <th className="pb-3 text-right">Due</th>
                <th className="pb-3 text-center">Status</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <TableRowsSkeleton rows={6} cols={8} />
              ) : purchases.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No purchase orders match your filters.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => {
                  const { total, paid, due, status } = getOrderNumbers(p);
                  return (
                    <tr
                      key={p.id}
                      onClick={() => void handleInspect(p.id)}
                      className="hover:bg-zinc-50/70 cursor-pointer"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47]">
                            <ArrowDownLeft className="h-4 w-4" />
                          </span>
                          <span className="text-[13px] font-semibold text-zinc-900">
                            {p.invoiceNumber?.trim() || "Internal / No Ref"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-600">
                        {p.supplier?.name || p.supplierId}
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-500">
                        {new Date(p.purchaseDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-4 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ৳
                        {total.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 pr-4 text-right text-xs font-semibold text-[#0D7A47] tabular-nums">
                        ৳
                        {paid.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 pr-4 text-right text-xs font-semibold tabular-nums">
                        <span
                          className={
                            due > 0 ? "text-amber-600" : "text-zinc-400"
                          }
                        >
                          ৳
                          {due.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-center">
                        <PurchaseStatusBadge status={status} />
                      </td>
                      <td
                        className="py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {due > 0 && (
                            <button
                              type="button"
                              onClick={() => openPayDueModal(p)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Wallet className="h-3 w-3" />
                              <span>Pay Due</span>
                            </button>
                          )}
                          <Link
                            href={`/purchases/new?editId=${encodeURIComponent(p.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Edit purchase ${p.invoiceNumber || p.id}`}
                            title="Edit purchase"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleShareWhatsApp(p)}
                            aria-label={`Share purchase ${p.invoiceNumber || p.id} on WhatsApp`}
                            title="Share on WhatsApp"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleInspect(p.id)}
                            aria-label={`Inspect purchase ${p.invoiceNumber || p.id}`}
                            title="View purchase voucher"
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
            itemLabel="purchases"
          />
        )}
      </div>
    </AppShell>
  );
}

export default function PurchasesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F6F8]" />}>
      <PurchasesPageContent />
    </Suspense>
  );
}
