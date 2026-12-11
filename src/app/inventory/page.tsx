"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Boxes,
  Building2,
  Calendar,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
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
  inventoryService,
  InventoryUnit,
  ItemStatus,
  Product,
  ProductCondition,
  productService,
  reportService,
  DashboardReportSummary,
} from "@/services/backend";

function getWarrantyInfo(unit: InventoryUnit) {
  const days = unit.warrantyDays;
  if (!days || days <= 0) {
    return { label: "No Warranty", expiryLabel: null, expired: false };
  }

  const baseDateStr =
    unit.status === "SOLD" && unit.saleItem?.sale?.saleDate
      ? unit.saleItem.sale.saleDate
      : unit.purchase?.purchaseDate || unit.createdAt;
  const baseDate = new Date(baseDateStr);
  if (Number.isNaN(baseDate.getTime())) {
    return { label: `${days} Days`, expiryLabel: null, expired: false };
  }

  const expiry = new Date(baseDate.getTime() + days * 86400000);
  return {
    label: `${days} Days`,
    expiryLabel: expiry.toLocaleDateString(),
    expired: expiry.getTime() < Date.now(),
    basisLabel: unit.status === "SOLD" ? "from sale date" : "from purchase date",
  };
}

function StatusBadge({ status }: { status: ItemStatus }) {
  const styles =
    status === "SOLD"
      ? "bg-blue-50 text-blue-700"
      : status === "DAMAGED"
        ? "bg-amber-50 text-amber-700"
        : "bg-[#E7F4ED] text-[#0D7A47]";

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles}`}
    >
      {status}
    </span>
  );
}

function ConditionBadge({ condition }: { condition: ProductCondition }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        condition === "NEW"
          ? "bg-[#E7F4ED] text-[#0D7A47]"
          : "bg-zinc-100 text-zinc-700"
      }`}
    >
      {condition}
    </span>
  );
}

interface InventoryCacheEntry {
  units: InventoryUnit[];
  meta: NormalizedPaginationMeta;
  products: Product[];
}

function InventoryPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialProductId = searchParams.get("productId") ?? "";

  // Live backend filter state
  const [statusFilter, setStatusFilter] = useState<"ALL" | ItemStatus>("ALL");
  const [conditionFilter, setConditionFilter] = useState<
    "ALL" | ProductCondition
  >("ALL");
  const [productFilter, setProductFilter] = useState<string>(initialProductId);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const initialCache = getQueryCache<InventoryCacheEntry>(
    buildQueryCacheKey("inventory", {
      page: 1,
      limit: 10,
      productId: initialProductId || undefined,
    })
  );

  const [units, setUnits] = useState<InventoryUnit[]>(
    () => initialCache?.units ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [products, setProducts] = useState<Product[]>(
    () => initialCache?.products ?? []
  );

  // Database-wide KPI summary (independent of the paginated table slice).
  const [dashboard, setDashboard] = useState<DashboardReportSummary | null>(
    null
  );
  const [soldTotal, setSoldTotal] = useState(0);
  const [damagedTotal, setDamagedTotal] = useState(0);

  const activeFilterCount =
    (statusFilter !== "ALL" ? 1 : 0) +
    (conditionFilter !== "ALL" ? 1 : 0) +
    (productFilter ? 1 : 0);

  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Unit Serial Lookup Modal
  const [inspectedUnit, setInspectedUnit] = useState<InventoryUnit | null>(
    null
  );
  const [inspectLoading, setInspectLoading] = useState(false);

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("inventory", {
        page,
        limit: pageSize,
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        condition: conditionFilter !== "ALL" ? conditionFilter : undefined,
        productId: productFilter || undefined,
        search: debouncedSearch || undefined,
      }),
    [page, pageSize, statusFilter, conditionFilter, productFilter, debouncedSearch]
  );

  const fetchInventory = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [invRes, prodRes, dashRes, soldRes, damagedRes] =
          await Promise.all([
            inventoryService.getAll({
              status: statusFilter !== "ALL" ? statusFilter : undefined,
              condition: conditionFilter !== "ALL" ? conditionFilter : undefined,
              productId: productFilter || undefined,
              search: debouncedSearch || undefined,
              page,
              limit: pageSize,
            }),
            productService.getAll({ limit: 100 }),
            reportService.getDashboard(),
            inventoryService.getAll({ status: "SOLD", limit: 1 }),
            inventoryService.getAll({ status: "DAMAGED", limit: 1 }),
          ]);
        const rawUnits = Array.isArray(invRes.data) ? invRes.data : [];
        const resolved = resolvePaginatedList(
          rawUnits,
          invRes.meta,
          page,
          pageSize
        );
        const productList = Array.isArray(prodRes.data) ? prodRes.data : [];
        setError(null);
        setUnits(resolved.items);
        setMeta(resolved.meta);
        setProducts(productList);
        setDashboard(dashRes.data ?? null);
        setSoldTotal(soldRes.meta?.total ?? 0);
        setDamagedTotal(damagedRes.meta?.total ?? 0);
        setQueryCache<InventoryCacheEntry>(cacheKey, {
          units: resolved.items,
          meta: resolved.meta,
          products: productList,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Unable to reach inventory backend."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      statusFilter,
      conditionFilter,
      productFilter,
      debouncedSearch,
      page,
      pageSize,
      cacheKey,
    ]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<InventoryCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setUnits(cached.units);
        setMeta(cached.meta);
        setProducts(cached.products);
        setLoading(false);
      });
    }
    Promise.all([
      inventoryService.getAll({
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        condition: conditionFilter !== "ALL" ? conditionFilter : undefined,
        productId: productFilter || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
      productService.getAll({ limit: 100 }),
      reportService.getDashboard(),
      inventoryService.getAll({ status: "SOLD", limit: 1 }),
      inventoryService.getAll({ status: "DAMAGED", limit: 1 }),
    ])
      .then(([invRes, prodRes, dashRes, soldRes, damagedRes]) => {
        if (!active) return;
        const rawUnits = Array.isArray(invRes.data) ? invRes.data : [];
        const resolved = resolvePaginatedList(
          rawUnits,
          invRes.meta,
          page,
          pageSize
        );
        const productList = Array.isArray(prodRes.data) ? prodRes.data : [];
        setError(null);
        setUnits(resolved.items);
        setMeta(resolved.meta);
        setProducts(productList);
        setDashboard(dashRes.data ?? null);
        setSoldTotal(soldRes.meta?.total ?? 0);
        setDamagedTotal(damagedRes.meta?.total ?? 0);
        setQueryCache<InventoryCacheEntry>(cacheKey, {
          units: resolved.items,
          meta: resolved.meta,
          products: productList,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Unable to reach inventory backend."),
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
    statusFilter,
    conditionFilter,
    productFilter,
    debouncedSearch,
    page,
    pageSize,
    cacheKey,
  ]);

  const handleStatusChange = async (
    id: string,
    status: "AVAILABLE" | "DAMAGED"
  ) => {
    const previousUnits = units;
    setUnits((prev) =>
      prev.map((u) => (u.id === id ? { ...u, status } : u))
    );
    try {
      await inventoryService.updateStatus(id, status);
      toast.success(`Updated unit status to ${status}.`);
      void fetchInventory(true);
    } catch (err) {
      setUnits(previousUnits);
      toast.error(getActionErrorMessage(err, "Failed to update status."));
    }
  };

  const handleInspectUnit = async (serialNumber: string) => {
    setInspectedUnit(null);
    setInspectLoading(true);
    try {
      const res = await inventoryService.getBySerial(serialNumber);
      setInspectedUnit(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to inspect serial unit."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  // KPI cards reflect the entire inventory across all pages, never the
  // current paginated slice. Stock value/units come from the dashboard
  // report; sold/damaged counts come from lightweight meta.total queries.
  const stats = useMemo(() => {
    return {
      available: dashboard?.stock.totalAvailableUnits ?? 0,
      sold: soldTotal,
      damaged: damagedTotal,
      availableValue: dashboard?.stock.totalStockValuation ?? 0,
    };
  }, [dashboard, soldTotal, damagedTotal]);

  const inspectedWarranty = inspectedUnit
    ? getWarrantyInfo(inspectedUnit)
    : null;

  return (
    <AppShell
      title="Serial"
      titleMuted="Inventory"
      subtitle="Track physical units, serial numbers, warranty, and stock condition"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void fetchInventory(false)}
            aria-label="Refresh inventory"
            title="Refresh inventory"
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-white h-8 w-8 sm:h-9 sm:w-9 text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <Link
            href="/purchases/new"
            className="inline-flex shrink-0 items-center justify-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white shadow-xs hover:bg-[#096138] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Record Purchase</span>
          </Link>
        </div>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchInventory(false)}
        />
      )}

      {/* Dynamic Backend KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-3.5 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-emerald-100/85">
            Available Stock Value
          </p>
          <div className="mt-1 sm:mt-1.5 text-[19px] sm:text-[26px] font-bold">
            <AnimatedNumber
              value={stats.availableValue}
              decimals={2}
              prefix="৳"
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Available Units
          </p>
          <div className="mt-1 sm:mt-1.5 text-[19px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.available} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Sold Units
          </p>
          <div className="mt-1 sm:mt-1.5 text-[19px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.sold} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Damaged Units
          </p>
          <div className="mt-1 sm:mt-1.5 text-[19px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber value={stats.damaged} />
          </div>
        </div>
      </div>

      {/* Serial / Batch Lookup & Unit History Modal */}
      <AnimatedModal
        open={Boolean(inspectedUnit) || inspectLoading}
        onClose={() => setInspectedUnit(null)}
        title={
          inspectedUnit
            ? inspectedUnit.isSerialized === false
              ? `Batch ${inspectedUnit.serialNumber}`
              : `Serial ${inspectedUnit.serialNumber}`
            : "Loading Unit History..."
        }
        subtitle={
          inspectedUnit?.product?.name || "Stock unit lookup & audit trail"
        }
        icon={<Boxes className="h-4 w-4" />}
      >
        {inspectLoading && !inspectedUnit ? (
          <p className="py-8 text-center text-sm text-zinc-400">
            Fetching unit history...
          </p>
        ) : inspectedUnit ? (
          <div className="space-y-4 text-xs">
            {/* Unit Info Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F8F9FA] p-4">
              <div>
                <p className="text-zinc-400">
                  {inspectedUnit.isSerialized === false
                    ? "Batch / SKU Code"
                    : "Serial Number"}
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#0D7A47]">
                  {inspectedUnit.isSerialized === false
                    ? inspectedUnit.serialNumber
                    : `SN: ${inspectedUnit.serialNumber}`}
                </p>
                {inspectedUnit.isSerialized === false && (
                  <p className="mt-1 inline-flex rounded-full bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    BATCH • {Math.max(0, Number(inspectedUnit.quantity ?? 1))}{" "}
                    {Number(inspectedUnit.quantity ?? 1) === 1
                      ? "unit"
                      : "units"}{" "}
                    available
                  </p>
                )}
              </div>
              <div>
                <p className="text-zinc-400">Product</p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {inspectedUnit.product?.name || inspectedUnit.productId}
                </p>
              </div>
              <div>
                <p className="text-zinc-400 mb-1">Condition</p>
                <ConditionBadge condition={inspectedUnit.condition} />
              </div>
              <div>
                <p className="text-zinc-400 mb-1">Status</p>
                <StatusBadge status={inspectedUnit.status} />
              </div>
              <div>
                <p className="text-zinc-400">Unit Cost</p>
                <p className="mt-0.5 font-semibold text-zinc-900 tabular-nums">
                  ৳
                  {Number(inspectedUnit.purchasePrice).toLocaleString(
                    "en-US",
                    { minimumFractionDigits: 2 }
                  )}
                </p>
                {inspectedUnit.isSerialized === false && (
                  <p className="mt-0.5 text-[11px] font-semibold text-[#0D7A47] tabular-nums">
                    Batch Value: ৳
                    {(
                      Number(inspectedUnit.purchasePrice) *
                      Math.max(0, Number(inspectedUnit.quantity ?? 1))
                    ).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                )}
              </div>
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-[#0D7A47]" />
                  <span>Warranty</span>
                </p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {inspectedWarranty?.label}
                </p>
                {inspectedWarranty?.expiryLabel && (
                  <p
                    className={`mt-0.5 text-[11px] font-medium ${
                      inspectedWarranty.expired
                        ? "text-red-600"
                        : "text-[#0D7A47]"
                    }`}
                  >
                    {inspectedWarranty.expired ? "Expired" : "Expires"}{" "}
                    {inspectedWarranty.expiryLabel} (
                    {inspectedWarranty.basisLabel})
                  </p>
                )}
              </div>
            </div>

            {/* Purchase Origin */}
            {inspectedUnit.purchase && (
              <div className="rounded-2xl border border-zinc-200/70 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-zinc-800 flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#0D7A47]" />
                    <span>Purchase Origin</span>
                  </p>
                  <Link
                    href="/purchases"
                    onClick={() => setInspectedUnit(null)}
                    className="font-mono text-[11px] font-semibold text-[#0D7A47] hover:underline"
                  >
                    {inspectedUnit.purchase.invoiceNumber ||
                      `PO #${inspectedUnit.purchase.id.slice(0, 8)}`}
                  </Link>
                </div>
                <p className="text-zinc-500">
                  Supplier:{" "}
                  <span className="font-medium text-zinc-800">
                    {inspectedUnit.purchase.supplier?.name || "—"}
                  </span>
                </p>
                <p className="text-zinc-500 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>
                    Purchased:{" "}
                    {inspectedUnit.purchase.purchaseDate
                      ? new Date(
                          inspectedUnit.purchase.purchaseDate
                        ).toLocaleDateString()
                      : "—"}
                  </span>
                </p>
                <p className="text-[11px] text-zinc-400 font-mono">
                  Purchase ID: {inspectedUnit.purchase.id}
                </p>
              </div>
            )}

            {/* Sale & Customer Info (if SOLD) */}
            {inspectedUnit.status === "SOLD" &&
              inspectedUnit.saleItem?.sale && (
                <div className="rounded-2xl border border-emerald-200/70 bg-[#EFF8F3]/60 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#0D7A47] flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Sale &amp; Customer Verification</span>
                    </p>
                    <Link
                      href={`/sales/${inspectedUnit.saleItem.sale.id}`}
                      onClick={() => setInspectedUnit(null)}
                      className="rounded-full bg-[#0D7A47] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white hover:bg-[#096138]"
                    >
                      {inspectedUnit.saleItem.sale.invoiceNumber}
                    </Link>
                  </div>
                  <p className="text-zinc-700">
                    Customer:{" "}
                    <span className="font-semibold text-zinc-900">
                      {inspectedUnit.saleItem.sale.customer?.name || "—"}
                    </span>
                    {inspectedUnit.saleItem.sale.customer?.phone && (
                      <span className="text-zinc-500">
                        {" "}
                        · {inspectedUnit.saleItem.sale.customer.phone}
                      </span>
                    )}
                  </p>
                  <p className="text-zinc-500">
                    Sale Date:{" "}
                    {new Date(
                      inspectedUnit.saleItem.sale.saleDate
                    ).toLocaleDateString()}
                  </p>
                </div>
              )}
          </div>
        ) : null}
      </AnimatedModal>

      {/* Serialized Inventory Table + Server-Side Filters */}
      <div className="gsap-bento-card bento-card p-4 sm:p-6">
        <div className="flex flex-col gap-2.5 pb-3.5 sm:pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full bg-[#F5F6F8] px-3.5 py-2 border border-zinc-200/60 flex-1 sm:max-w-xs">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search serial number or product..."
                className="flex-1 bg-transparent text-xs text-zinc-800 outline-none min-w-0"
              />
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-label="Toggle filters"
              title="Toggle filters"
              className={`sm:hidden relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                filtersOpen || activeFilterCount > 0
                  ? "border-[#0D7A47]/40 bg-[#E7F4ED] text-[#0D7A47]"
                  : "border-zinc-200/80 bg-[#F5F6F8] text-zinc-700"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0D7A47] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          <div
            className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              filtersOpen
                ? "grid-rows-[1fr] opacity-100 mt-0.5"
                : "grid-rows-[0fr] opacity-0 pointer-events-none -mt-2"
            } sm:grid-rows-[1fr] sm:opacity-100 sm:pointer-events-auto sm:mt-0`}
          >
            <div className="overflow-hidden sm:overflow-visible">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 rounded-2xl sm:rounded-none bg-[#FAFBFB] sm:bg-transparent p-3 sm:p-0 border border-zinc-200/70 sm:border-0">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider shrink-0 w-16 sm:w-auto">
                      Product
                    </span>
                    <select
                      value={productFilter}
                      onChange={(e) => {
                        setProductFilter(e.target.value);
                        setPage(1);
                      }}
                      aria-label="Filter by product"
                      className="min-w-0 flex-1 sm:w-44 rounded-full border border-zinc-200/80 bg-white sm:bg-[#F5F6F8] px-3 py-1.5 text-xs font-medium text-zinc-700 outline-none focus:border-[#0D7A47]"
                    >
                      <option value="">All Products</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider shrink-0 w-16 sm:w-auto">
                      Condition
                    </span>
                    <div className="flex items-center gap-0.5 rounded-full bg-white sm:bg-[#F5F6F8] p-1 border border-zinc-200/70 sm:border-0">
                      {(["ALL", "NEW", "USED"] as const).map((cond) => (
                        <button
                          key={cond}
                          type="button"
                          onClick={() => {
                            setConditionFilter(cond);
                            setPage(1);
                          }}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                            conditionFilter === cond
                              ? "bg-[#0D7A47] sm:bg-white text-white sm:text-zinc-900 shadow-2xs"
                              : "text-zinc-500 hover:text-zinc-900"
                          }`}
                        >
                          {cond === "ALL"
                            ? "All"
                            : cond === "NEW"
                              ? "New"
                              : "Used"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
                    <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider shrink-0 w-16 sm:w-auto">
                      Status
                    </span>
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {(["ALL", "AVAILABLE", "SOLD", "DAMAGED"] as const).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setStatusFilter(st);
                              setPage(1);
                            }}
                            className={`shrink-0 rounded-full px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-[11.5px] font-medium cursor-pointer transition-colors ${
                              statusFilter === st
                                ? "bg-[#0D7A47] text-white"
                                : "bg-white sm:bg-[#F5F6F8] text-zinc-600 hover:text-zinc-900 border border-zinc-200/70 sm:border-0"
                            }`}
                          >
                            {st === "ALL"
                              ? "All"
                              : st === "AVAILABLE"
                                ? "Available"
                                : st === "SOLD"
                                  ? "Sold"
                                  : "Damaged"}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setProductFilter("");
                        setConditionFilter("ALL");
                        setStatusFilter("ALL");
                        setPage(1);
                      }}
                      className="shrink-0 text-[11.5px] font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <MobileRowsSkeleton count={5} />
          ) : units.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No inventory units match your filters.
            </p>
          ) : (
            units.map((unit) => {
              const warranty = getWarrantyInfo(unit);
              const isBatch = unit.isSerialized === false;
              const qty = Math.max(0, Number(unit.quantity ?? 1));
              const unitCost = Number(unit.purchasePrice || 0);
              const batchValue = unitCost * qty;
              return (
                <div
                  key={unit.id}
                  className="rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleInspectUnit(unit.serialNumber)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            isBatch
                              ? "bg-indigo-50 border border-indigo-200/80 text-indigo-700"
                              : "bg-[#E7F4ED] text-[#0D7A47]"
                          }`}
                        >
                          {isBatch
                            ? `BATCH • ${qty} ${qty === 1 ? "unit" : "units"} available`
                            : `SN: ${unit.serialNumber}`}
                        </span>
                      </div>
                      {isBatch && (
                        <p className="font-mono text-[10.5px] text-zinc-400 truncate mt-1">
                          SKU: {unit.serialNumber}
                        </p>
                      )}
                      <p className="text-[13px] font-medium text-zinc-900 truncate mt-0.5">
                        {unit.product?.name || unit.productId}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right tabular-nums">
                        <span className="text-[13px] font-semibold text-zinc-900 block">
                          ৳
                          {unitCost.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                        {isBatch && (
                          <span className="text-[10.5px] text-zinc-500 block">
                            Total ৳
                            {batchValue.toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleInspectUnit(unit.serialNumber)
                        }
                        aria-label={`Inspect ${unit.serialNumber}`}
                        className="rounded-full p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500 truncate min-w-0">
                      {unit.condition} · {warranty.label}
                      {unit.purchase?.supplier?.name
                        ? ` · ${unit.purchase.supplier.name}`
                        : ""}
                    </span>
                    {unit.status === "SOLD" ? (
                      <StatusBadge status={unit.status} />
                    ) : (
                      <select
                        value={unit.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            unit.id,
                            e.target.value as "AVAILABLE" | "DAMAGED"
                          )
                        }
                        aria-label={`Change status for ${unit.serialNumber}`}
                        className="shrink-0 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 outline-none"
                      >
                        <option value="AVAILABLE">AVAILABLE</option>
                        <option value="DAMAGED">DAMAGED</option>
                      </select>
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
                <th className="pb-3">Serial / Batch</th>
                <th className="pb-3">Product</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Condition</th>
                <th className="pb-3">Warranty</th>
                <th className="pb-3">Status</th>
                <th className="pb-3 text-right">Unit Cost / Value</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <TableRowsSkeleton rows={6} cols={8} />
              ) : units.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No inventory units match your filters.
                  </td>
                </tr>
              ) : (
                units.map((unit) => {
                  const warranty = getWarrantyInfo(unit);
                  const isBatch = unit.isSerialized === false;
                  const qty = Math.max(0, Number(unit.quantity ?? 1));
                  const unitCost = Number(unit.purchasePrice || 0);
                  const batchValue = unitCost * qty;
                  return (
                    <tr key={unit.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectUnit(unit.serialNumber)
                          }
                          className="text-left group cursor-pointer"
                        >
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                              isBatch
                                ? "bg-indigo-50 border border-indigo-200/80 text-indigo-700 group-hover:bg-indigo-100"
                                : "bg-[#E7F4ED] text-[#0D7A47] group-hover:bg-[#d7eee2]"
                            }`}
                          >
                            {isBatch
                              ? `BATCH • ${qty} ${qty === 1 ? "unit" : "units"} available`
                              : `SN: ${unit.serialNumber}`}
                          </span>
                          {isBatch && (
                            <span className="mt-0.5 block font-mono text-[10.5px] text-zinc-400">
                              {unit.serialNumber}
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="text-[13px] font-medium text-zinc-900">
                          {unit.product?.name || unit.productId}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {unit.product?.category}
                          {unit.product?.brand
                            ? ` · ${unit.product.brand}`
                            : ""}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-600">
                        {unit.purchase?.supplier?.name || "—"}
                      </td>
                      <td className="py-3 pr-4">
                        <ConditionBadge condition={unit.condition} />
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-600">
                        {warranty.label}
                      </td>
                      <td className="py-3 pr-4">
                        {unit.status === "SOLD" ? (
                          <StatusBadge status={unit.status} />
                        ) : (
                          <select
                            value={unit.status}
                            onChange={(e) =>
                              void handleStatusChange(
                                unit.id,
                                e.target.value as "AVAILABLE" | "DAMAGED"
                              )
                            }
                            aria-label={`Change status for ${unit.serialNumber}`}
                            className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 outline-none focus:border-[#0D7A47]"
                          >
                            <option value="AVAILABLE">AVAILABLE</option>
                            <option value="DAMAGED">DAMAGED</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        <span>
                          ৳
                          {unitCost.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                        {isBatch && (
                          <span className="block text-[10.5px] font-medium text-zinc-500">
                            Batch: ৳
                            {batchValue.toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectUnit(unit.serialNumber)
                          }
                          aria-label={`Inspect ${unit.serialNumber}`}
                          title="Inspect unit history"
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

        {/* Pagination Footer */}
        {!loading && meta.total > 0 && (
          <PaginationControls
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setPageSize(nextLimit);
              setPage(1);
            }}
            itemLabel="units"
          />
        )}
      </div>
    </AppShell>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F6F8]" />}>
      <InventoryPageContent />
    </Suspense>
  );
}
