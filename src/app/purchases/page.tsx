"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  Building2,
  Calendar,
  Copy,
  Eye,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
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
  setQueryCache,
} from "@/lib/api";
import {
  Product,
  ProductCondition,
  productService,
  PurchaseOrder,
  purchaseService,
  Supplier,
  supplierService,
} from "@/services/backend";

interface DraftPurchaseItem {
  productId: string;
  serialNumber: string;
  condition: ProductCondition;
  purchasePrice: string;
  warrantyDays: string;
}

const EMPTY_ITEM: DraftPurchaseItem = {
  productId: "",
  serialNumber: "",
  condition: "NEW",
  purchasePrice: "120",
  warrantyDays: "365",
};

const SERIAL_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createUniqueSerial(used: Set<string>): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const datePart = `${y}${m}${d}`;

  for (let attempt = 0; attempt < 50; attempt++) {
    let suffix = "";
    for (let i = 0; i < 4; i++) {
      suffix += SERIAL_CHARS[Math.floor(Math.random() * SERIAL_CHARS.length)];
    }
    const candidate = `SN-${datePart}-${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `SN-${datePart}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

interface PurchasesCacheEntry {
  purchases: PurchaseOrder[];
  meta: NormalizedPaginationMeta;
  suppliers: Supplier[];
  products: Product[];
}

function PurchasesPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialSupplierId = searchParams.get("supplierId") ?? "";

  // Live backend filter state
  const [supplierFilter, setSupplierFilter] = useState(initialSupplierId);
  const [filterDate, setFilterDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300);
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

  // Create Purchase Modal (auto-opens if navigated with ?supplierId=)
  const [showForm, setShowForm] = useState(Boolean(initialSupplierId));
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>([
    { ...EMPTY_ITEM },
  ]);

  const serialInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  // Bulk Add Serials Drawer state inside "+ New Purchase" modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkProductId, setBulkProductId] = useState("");
  const [bulkCondition, setBulkCondition] = useState<ProductCondition>("NEW");
  const [bulkPurchasePrice, setBulkPurchasePrice] = useState("120");
  const [bulkWarrantyDays, setBulkWarrantyDays] = useState("365");
  const [bulkSerialText, setBulkSerialText] = useState("");

  // Purchase Voucher Detail Modal (GET /purchases/:id)
  const [inspectedPurchase, setInspectedPurchase] =
    useState<PurchaseOrder | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const dateBounds = useMemo(() => {
    if (!filterDate) return { startIso: undefined, endIso: undefined };
    return {
      startIso: new Date(`${filterDate}T00:00:00.000Z`).toISOString(),
      endIso: new Date(`${filterDate}T23:59:59.999Z`).toISOString(),
    };
  }, [filterDate]);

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

  const handleInspect = async (id: string) => {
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
    const nextIdx = idx + 1;
    const cloned: DraftPurchaseItem = {
      productId: source.productId,
      serialNumber: "",
      condition: source.condition,
      purchasePrice: source.purchasePrice,
      warrantyDays: source.warrantyDays,
    };
    setDraftItems((prev) => [
      ...prev.slice(0, nextIdx),
      cloned,
      ...prev.slice(nextIdx),
    ]);
    requestAnimationFrame(() => {
      const target = serialInputRefs.current[nextIdx];
      target?.focus();
      target?.scrollIntoView({ block: "nearest" });
    });
  };

  const parsedBulkSerials = useMemo(() => {
    const seen = new Set<string>();
    const existing = new Set(
      draftItems
        .map((d) => d.serialNumber.trim().toLowerCase())
        .filter(Boolean)
    );
    const valid: string[] = [];
    for (const raw of bulkSerialText.split(/[\r\n,]+/)) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key) || existing.has(key)) continue;
      seen.add(key);
      valid.push(trimmed);
    }
    return valid;
  }, [bulkSerialText, draftItems]);

  const handleAutoSerialRow = (idx: number) => {
    const used = new Set<string>([
      ...draftItems.map((d) => d.serialNumber.trim().toLowerCase()),
      ...parsedBulkSerials.map((s) => s.toLowerCase()),
    ]);
    updateDraftItem(idx, { serialNumber: createUniqueSerial(used) });
  };

  const handleAutoSerialBulk = () => {
    const used = new Set<string>([
      ...draftItems.map((d) => d.serialNumber.trim().toLowerCase()),
      ...parsedBulkSerials.map((s) => s.toLowerCase()),
    ]);
    const generated = createUniqueSerial(used);
    setBulkSerialText((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n${generated}\n` : `${generated}\n`;
    });
  };

  const handleInsertBulkSerials = () => {
    if (!bulkProductId) {
      toast.error("Select a product for bulk serials.");
      return;
    }
    if (!Number(bulkPurchasePrice) || Number(bulkPurchasePrice) <= 0) {
      toast.error("Enter a valid purchase price for bulk units.");
      return;
    }
    if (parsedBulkSerials.length === 0) {
      toast.error("Paste or scan at least one unique serial number.");
      return;
    }

    const newRows: DraftPurchaseItem[] = parsedBulkSerials.map((sn) => ({
      productId: bulkProductId,
      serialNumber: sn,
      condition: bulkCondition,
      purchasePrice: bulkPurchasePrice,
      warrantyDays: bulkWarrantyDays,
    }));

    setDraftItems((prev) => {
      const isSingleEmpty =
        prev.length === 1 && !prev[0].serialNumber.trim();
      return isSingleEmpty ? newRows : [...prev, ...newRows];
    });
    setBulkSerialText("");
    setBulkOpen(false);
    toast.success(
      `Inserted ${newRows.length} serialized ${
        newRows.length === 1 ? "unit" : "units"
      }.`
    );
  };

  const openCreateModal = () => {
    if (!supplierId && supplierFilter) {
      setSupplierId(supplierFilter);
    }
    setInvoiceNumber("");
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setNotes("");
    const defaultProdId = products[0]?.id || "";
    setDraftItems([{ ...EMPTY_ITEM, productId: defaultProdId }]);
    setBulkOpen(false);
    setBulkProductId(defaultProdId);
    setBulkCondition("NEW");
    setBulkPurchasePrice("120");
    setBulkWarrantyDays("365");
    setBulkSerialText("");
    setShowForm(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    if (!supplierId) {
      toast.error("Select a supplier first.");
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
        notes: notes.trim() || undefined,
        items: draftItems.map((item) => ({
          productId: item.productId,
          serialNumber: item.serialNumber.trim(),
          condition: item.condition,
          purchasePrice: Number(item.purchasePrice),
          warrantyDays: item.warrantyDays
            ? Number(item.warrantyDays)
            : undefined,
        })),
      });
      const matchedSupplier = suppliers.find((s) => s.id === supplierId);
      const createdOrder: PurchaseOrder = {
        ...res.data,
        supplier: res.data.supplier ?? matchedSupplier,
      };
      setPurchases((prev) => [createdOrder, ...prev]);
      setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
      setInvoiceNumber("");
      setNotes("");
      setDraftItems([{ ...EMPTY_ITEM }]);
      setShowForm(false);
      toast.success(
        `Purchase recorded (${res.data.items?.length ?? draftItems.length} serialized unit${
          (res.data.items?.length ?? draftItems.length) === 1 ? "" : "s"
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

  const draftTotal = useMemo(
    () =>
      draftItems.reduce(
        (sum, item) => sum + (Number(item.purchasePrice) || 0),
        0
      ),
    [draftItems]
  );

  const stats = useMemo(() => {
    const totalSpend = purchases.reduce(
      (sum, p) => sum + Number(p.totalAmount || 0),
      0
    );
    const totalUnits = purchases.reduce(
      (sum, p) => sum + (p._count?.items ?? p.items?.length ?? 0),
      0
    );
    return {
      totalSpend,
      orderCount: meta.total > 0 ? meta.total : purchases.length,
      totalUnits,
    };
  }, [purchases, meta.total]);

  return (
    <AppShell
      title="Purchases"
      titleMuted="Inbound"
      subtitle="Record supplier purchases, unit costs, and serialized stock intake"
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
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>New Purchase</span>
          </button>
        </div>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchAll(false)}
        />
      )}

      {/* Dynamic KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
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
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Purchase Orders
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.orderCount} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Units Purchased
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber value={stats.totalUnits} />
          </div>
        </div>
      </div>

      {/* Create Multi-Item Purchase Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Record Purchase Order"
        subtitle="Add one or more serialized units from a supplier"
        icon={<ArrowDownLeft className="h-4 w-4" />}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Supplier
              </label>
              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Supplier Invoice # (optional)
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="PUR-2026-01"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Purchase Date
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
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
                placeholder="Batch intake"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-700">
                Serialized Units ({draftItems.length})
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBulkOpen((prev) => {
                      const next = !prev;
                      if (next && !bulkProductId && products[0]?.id) {
                        setBulkProductId(products[0].id);
                      }
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    bulkOpen
                      ? "bg-[#0D7A47] text-white"
                      : "bg-[#F5F6F8] text-zinc-700 border border-zinc-200/80 hover:bg-zinc-100"
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>Bulk Add Serials</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      { ...EMPTY_ITEM, productId: products[0]?.id || "" },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Unit</span>
                </button>
              </div>
            </div>

            {/* Bulk Add Serials Drawer (Fast Scanner & Paste Mode) */}
            {bulkOpen && (
              <div className="rounded-2xl border border-[#0D7A47]/25 bg-[#F4FBF7] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#0D7A47]">
                      Fast Scanner &amp; Paste Mode
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Set shared details once, then scan or paste multiple serials
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoSerialBulk}
                    title="Auto-generate unique serial line"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white border border-[#0D7A47]/30 px-2.5 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Auto</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={bulkProductId}
                    onChange={(e) => setBulkProductId(e.target.value)}
                    aria-label="Bulk Product"
                    className="sm:col-span-2 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                  >
                    <option value="">Select product</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bulkCondition}
                    onChange={(e) =>
                      setBulkCondition(e.target.value as ProductCondition)
                    }
                    aria-label="Bulk Condition"
                    className="rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                  >
                    <option value="NEW">NEW</option>
                    <option value="USED">USED</option>
                  </select>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      value={bulkPurchasePrice}
                      onChange={(e) => setBulkPurchasePrice(e.target.value)}
                      placeholder="Cost (৳)"
                      aria-label="Bulk Cost"
                      className="min-w-0 rounded-xl border border-zinc-200 bg-white px-2 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={bulkWarrantyDays}
                      onChange={(e) => setBulkWarrantyDays(e.target.value)}
                      placeholder="Days"
                      aria-label="Bulk Warranty days"
                      className="min-w-0 rounded-xl border border-zinc-200 bg-white px-2 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    />
                  </div>
                </div>

                <div>
                  <textarea
                    rows={3}
                    value={bulkSerialText}
                    onChange={(e) => setBulkSerialText(e.target.value)}
                    placeholder="Scan barcodes or paste serial numbers (one per line or comma-separated)..."
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#0D7A47] resize-y"
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-600 tabular-nums">
                      <strong className="text-[#0D7A47]">
                        {parsedBulkSerials.length}
                      </strong>{" "}
                      valid unique{" "}
                      {parsedBulkSerials.length === 1 ? "serial" : "serials"}{" "}
                      detected
                    </span>
                    <button
                      type="button"
                      disabled={parsedBulkSerials.length === 0}
                      onClick={handleInsertBulkSerials}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        Insert {parsedBulkSerials.length}{" "}
                        {parsedBulkSerials.length === 1 ? "Unit" : "Units"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1 thin-scrollbar">
              {draftItems.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#F7F8FA] p-3 border border-zinc-200/60 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      required
                      value={item.productId}
                      onChange={(e) =>
                        updateDraftItem(idx, { productId: e.target.value })
                      }
                      aria-label="Product"
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    >
                      <option value="">Select product</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={(el) => {
                          serialInputRefs.current[idx] = el;
                        }}
                        type="text"
                        required
                        minLength={2}
                        value={item.serialNumber}
                        onChange={(e) =>
                          updateDraftItem(idx, { serialNumber: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleDuplicateRow(idx);
                          }
                        }}
                        placeholder="Scan or enter serial (Enter for next)"
                        className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#0D7A47]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAutoSerialRow(idx)}
                        title="Auto-generate unique serial"
                        aria-label={`Auto-generate serial for row ${idx + 1}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] hover:border-[#0D7A47]/30 cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Auto</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
                    <select
                      value={item.condition}
                      onChange={(e) =>
                        updateDraftItem(idx, {
                          condition: e.target.value as ProductCondition,
                        })
                      }
                      aria-label="Condition"
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    >
                      <option value="NEW">NEW</option>
                      <option value="USED">USED</option>
                    </select>
                    <input
                      type="number"
                      required
                      min={1}
                      step="0.01"
                      value={item.purchasePrice}
                      onChange={(e) =>
                        updateDraftItem(idx, { purchasePrice: e.target.value })
                      }
                      placeholder="Cost (৳)"
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.warrantyDays}
                      onChange={(e) =>
                        updateDraftItem(idx, { warrantyDays: e.target.value })
                      }
                      placeholder="Warranty days"
                      className="rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    />
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => handleDuplicateRow(idx)}
                        title="Duplicate Row"
                        aria-label="Duplicate Row"
                        className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-1.5 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        <span className="hidden sm:inline">Duplicate</span>
                      </button>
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
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
            <p className="text-xs text-zinc-500">
              Order Total:{" "}
              <strong className="text-sm text-zinc-900 tabular-nums">
                ৳
                {draftTotal.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </strong>
            </p>
            <div className="flex items-center gap-2">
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
                <span>{submitting ? "Saving..." : "Save Purchase"}</span>
              </button>
            </div>
          </div>
        </form>
      </AnimatedModal>

      {/* Purchase Voucher Detail Modal (GET /purchases/:id) */}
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
                <p className="text-zinc-400 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>Voucher Info</span>
                </p>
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
                    <span>Recorded By: {inspectedPurchase.createdBy.name}</span>
                  </p>
                )}
                <p className="font-bold text-[#0D7A47] text-sm pt-0.5 tabular-nums">
                  Total: ৳
                  {Number(inspectedPurchase.totalAmount).toLocaleString(
                    "en-US",
                    { minimumFractionDigits: 2 }
                  )}
                </p>
              </div>
            </div>

            {inspectedPurchase.notes && (
              <p className="rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-zinc-600">
                <strong className="font-semibold text-zinc-800">Notes:</strong>{" "}
                {inspectedPurchase.notes}
              </p>
            )}

            <div className="space-y-2">
              <p className="font-semibold text-zinc-700 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0D7A47]" />
                <span>
                  Serialized Units Received (
                  {inspectedPurchase.items?.length ?? 0})
                </span>
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto thin-scrollbar pr-1">
                {(inspectedPurchase.items || []).map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-900 truncate">
                        {unit.product?.name || "Hardware Unit"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-[#0D7A47]">
                          {unit.serialNumber}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            unit.condition === "NEW"
                              ? "bg-[#E7F4ED] text-[#0D7A47]"
                              : "bg-zinc-200/80 text-zinc-700"
                          }`}
                        >
                          {unit.condition}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {unit.warrantyDays && unit.warrantyDays > 0
                            ? `${unit.warrantyDays}d warranty`
                            : "No Warranty"}
                        </span>
                      </div>
                    </div>
                    <span className="font-semibold text-zinc-900 tabular-nums shrink-0">
                      ৳
                      {Number(unit.purchasePrice).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Purchases List + Server-Side Filters */}
      <div className="gsap-bento-card bento-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 rounded-full bg-[#F5F6F8] px-3 py-1 sm:py-1.5 border border-zinc-200/70 min-w-0 flex-1 sm:max-w-[220px]">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search invoice or supplier..."
                className="flex-1 bg-transparent text-xs text-zinc-800 outline-none min-w-0"
              />
            </div>
            <select
              value={supplierFilter}
              onChange={(e) => {
                setSupplierFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by supplier"
              className="w-[112px] sm:w-36 shrink-0 rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium text-zinc-700 outline-none focus:border-[#0D7A47] truncate"
            >
              <option value="">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => {
                setFilterDate(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by date"
              className="w-[122px] sm:w-auto rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs text-zinc-700 outline-none focus:border-[#0D7A47]"
            />
            {filterDate && (
              <button
                type="button"
                onClick={() => {
                  setFilterDate("");
                  setPage(1);
                }}
                aria-label="Clear date filter"
                className="rounded-full px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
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
              const unitCount = p._count?.items ?? p.items?.length ?? 0;
              return (
                <div
                  key={p.id}
                  onClick={() => void handleInspect(p.id)}
                  className="flex items-center justify-between rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-zinc-900 truncate">
                      {p.invoiceNumber?.trim() || "Internal / No Ref"}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                      {p.supplier?.name || p.supplierId} · {unitCount}{" "}
                      {unitCount === 1 ? "unit" : "units"}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <p className="text-[13px] font-semibold text-zinc-900 tabular-nums">
                      ৳
                      {Number(p.totalAmount).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {new Date(p.purchaseDate).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop/Tablet Table (sm+) */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[600px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Units</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Total Cost</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <TableRowsSkeleton rows={6} cols={6} />
              ) : purchases.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No purchase orders match your filters.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => {
                  const unitCount = p._count?.items ?? p.items?.length ?? 0;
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
                      <td className="py-3 pr-4 text-xs font-medium text-zinc-700">
                        {unitCount} {unitCount === 1 ? "unit" : "units"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-500">
                        {new Date(p.purchaseDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-4 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ৳
                        {Number(p.totalAmount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td
                        className="py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => void handleInspect(p.id)}
                          aria-label={`Inspect purchase ${p.invoiceNumber || p.id}`}
                          title="View purchase voucher"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 hover:bg-[#E7F4ED] hover:text-[#0D7A47] transition-colors cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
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
