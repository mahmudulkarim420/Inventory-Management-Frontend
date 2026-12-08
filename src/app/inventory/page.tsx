"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Boxes,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthGuard";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  inventoryService,
  InventoryUnit,
  ItemStatus,
  Product,
  ProductCondition,
  productService,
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

function InventoryPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialProductId = searchParams.get("productId") ?? "";
  const { isOwner } = useAuth();

  const [units, setUnits] = useState<InventoryUnit[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // Live backend filter state
  const [statusFilter, setStatusFilter] = useState<"ALL" | ItemStatus>("ALL");
  const [conditionFilter, setConditionFilter] = useState<
    "ALL" | ProductCondition
  >("ALL");
  const [productFilter, setProductFilter] = useState<string>(initialProductId);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const activeFilterCount =
    (statusFilter !== "ALL" ? 1 : 0) +
    (conditionFilter !== "ALL" ? 1 : 0) +
    (productFilter ? 1 : 0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Unit Serial Lookup Modal
  const [inspectedUnit, setInspectedUnit] = useState<InventoryUnit | null>(
    null
  );
  const [inspectLoading, setInspectLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchInventory = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [invRes, prodRes] = await Promise.all([
          inventoryService.getAll({
            status: statusFilter !== "ALL" ? statusFilter : undefined,
            condition: conditionFilter !== "ALL" ? conditionFilter : undefined,
            productId: productFilter || undefined,
            search: debouncedSearch || undefined,
          }),
          productService.getAll(),
        ]);
        setError(null);
        setUnits(Array.isArray(invRes.data) ? invRes.data : []);
        setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Unable to reach inventory backend.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, conditionFilter, productFilter, debouncedSearch]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      inventoryService.getAll({
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        condition: conditionFilter !== "ALL" ? conditionFilter : undefined,
        productId: productFilter || undefined,
        search: debouncedSearch || undefined,
      }),
      productService.getAll(),
    ])
      .then(([invRes, prodRes]) => {
        if (!active) return;
        setError(null);
        setUnits(Array.isArray(invRes.data) ? invRes.data : []);
        setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Unable to reach inventory backend.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, conditionFilter, productFilter, debouncedSearch]);

  const handleStatusChange = async (
    id: string,
    status: "AVAILABLE" | "DAMAGED"
  ) => {
    try {
      await inventoryService.updateStatus(id, status);
      toast.success(`Updated unit status to ${status}.`);
      await fetchInventory(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update status."
      );
    }
  };

  const handleInspectUnit = async (serialNumber: string) => {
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

  const stats = useMemo(() => {
    const available = units.filter((u) => u.status === "AVAILABLE");
    const sold = units.filter((u) => u.status === "SOLD");
    const damaged = units.filter((u) => u.status === "DAMAGED");
    const availableValue = available.reduce(
      (sum, u) => sum + Number(u.purchasePrice || 0),
      0
    );
    return {
      available: available.length,
      sold: sold.length,
      damaged: damaged.length,
      availableValue,
    };
  }, [units]);

  const inspectedWarranty = inspectedUnit
    ? getWarrantyInfo(inspectedUnit)
    : null;

  const totalPages = Math.max(1, Math.ceil(units.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const paginatedUnits = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return units.slice(start, start + pageSize);
  }, [units, currentPage, pageSize]);

  const pageNumbers = useMemo(() => {
    const pages: Array<number | "ellipsis"> = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (currentPage > 3) pages.push("ellipsis");
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (currentPage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [currentPage, totalPages]);

  const rangeStart = units.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(units.length, currentPage * pageSize);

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

      {/* Dynamic Backend KPI Strip (Available Stock Value restricted to OWNER) */}
      <div
        className={`grid gap-3 sm:gap-4 ${
          isOwner ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3"
        }`}
      >
        {isOwner && (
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
        )}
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

      {/* Serial Number Lookup & Unit History Modal */}
      <AnimatedModal
        open={Boolean(inspectedUnit) || inspectLoading}
        onClose={() => setInspectedUnit(null)}
        title={
          inspectedUnit
            ? `Serial ${inspectedUnit.serialNumber}`
            : "Loading Unit History..."
        }
        subtitle={
          inspectedUnit?.product?.name || "Serialized unit lookup & audit trail"
        }
        icon={<Boxes className="h-4 w-4" />}
      >
        {inspectLoading && !inspectedUnit ? (
          <p className="py-8 text-center text-sm text-zinc-400">
            Fetching serial unit history...
          </p>
        ) : inspectedUnit ? (
          <div className="space-y-4 text-xs">
            {/* Unit Info Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F8F9FA] p-4">
              <div>
                <p className="text-zinc-400">Serial Number</p>
                <p className="mt-0.5 font-mono font-semibold text-[#0D7A47]">
                  {inspectedUnit.serialNumber}
                </p>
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
              {isOwner && (
                <div>
                  <p className="text-zinc-400">Purchase Price</p>
                  <p className="mt-0.5 font-semibold text-zinc-900 tabular-nums">
                    ৳
                    {Number(inspectedUnit.purchasePrice).toLocaleString(
                      "en-US",
                      { minimumFractionDigits: 2 }
                    )}
                  </p>
                </div>
              )}
              <div className={isOwner ? "" : "col-span-2"}>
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
                    {new Date(
                      inspectedUnit.purchase.purchaseDate
                    ).toLocaleDateString()}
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
            <p className="py-8 text-center text-sm text-zinc-400">
              Loading serialized units...
            </p>
          ) : units.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No inventory units match your filters.
            </p>
          ) : (
            paginatedUnits.map((unit) => {
              const warranty = getWarrantyInfo(unit);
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
                      <p className="font-mono text-xs font-semibold text-[#0D7A47] truncate">
                        {unit.serialNumber}
                      </p>
                      <p className="text-[13px] font-medium text-zinc-900 truncate mt-0.5">
                        {unit.product?.name || unit.productId}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isOwner && (
                        <span className="text-[13px] font-semibold text-zinc-900 tabular-nums">
                          ৳
                          {Number(unit.purchasePrice).toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      )}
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
                    {unit.status === "SOLD" || !isOwner ? (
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
                <th className="pb-3">Serial Number</th>
                <th className="pb-3">Product</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Condition</th>
                <th className="pb-3">Warranty</th>
                <th className="pb-3">Status</th>
                {isOwner && <th className="pb-3 text-right">Purchase Price</th>}
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={isOwner ? 8 : 7}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    Loading serialized units...
                  </td>
                </tr>
              ) : units.length === 0 ? (
                <tr>
                  <td
                    colSpan={isOwner ? 8 : 7}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No inventory units match your filters.
                  </td>
                </tr>
              ) : (
                paginatedUnits.map((unit) => {
                  const warranty = getWarrantyInfo(unit);
                  return (
                    <tr key={unit.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectUnit(unit.serialNumber)
                          }
                          className="font-mono text-xs font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                        >
                          {unit.serialNumber}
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
                        {unit.status === "SOLD" || !isOwner ? (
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
                      {isOwner && (
                        <td className="py-3 pr-4 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                          ৳
                          {Number(unit.purchasePrice).toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                      )}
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
        {!loading && units.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-zinc-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-zinc-500">
            <div className="flex items-center justify-between sm:justify-start gap-3">
              <span className="tabular-nums">
                Showing{" "}
                <strong className="font-semibold text-zinc-800">
                  {rangeStart}–{rangeEnd}
                </strong>{" "}
                of{" "}
                <strong className="font-semibold text-zinc-800">
                  {units.length}
                </strong>{" "}
                units
              </span>
              <div className="flex items-center gap-1.5">
                <label htmlFor="inv-page-size" className="text-zinc-400">
                  Rows
                </label>
                <select
                  id="inv-page-size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded-full border border-zinc-200 bg-[#FAFBFB] px-2.5 py-1 text-xs font-medium text-zinc-700 outline-none focus:border-[#0D7A47]"
                >
                  {[10, 20, 50].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-end gap-1">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {pageNumbers.map((item, idx) =>
                item === "ellipsis" ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-1.5 text-zinc-400 select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPage(item)}
                    aria-current={currentPage === item ? "page" : undefined}
                    className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-full px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                      currentPage === item
                        ? "bg-[#0D7A47] text-white shadow-2xs"
                        : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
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
