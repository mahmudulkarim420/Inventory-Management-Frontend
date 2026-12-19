"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Eye,
  LayoutGrid,
  List,
  Loader2,
  PackagePlus,
  Pencil,
  RefreshCw,
  Search,
  Tag,
  Trash2,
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
import {
  CardGridSkeleton,
  MobileRowsSkeleton,
  TableRowsSkeleton,
} from "@/components/ui/Skeleton";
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
  Product,
  productService,
  UnitType,
} from "@/services/backend";

const PART_CATEGORIES = [
  "CPU",
  "GPU",
  "RAM",
  "SSD",
  "MOTHERBOARD",
  "PSU",
  "MONITOR",
] as const;

function normalizeCategory(raw: string): string {
  return raw.trim().toUpperCase();
}

function dedupeCategories(list: Product[]): string[] {
  const seen = new Set<string>();
  for (const p of list) {
    if (!p.category) continue;
    const norm = normalizeCategory(p.category);
    if (norm) seen.add(norm);
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

interface ProductsCacheEntry {
  products: Product[];
  meta: NormalizedPaginationMeta;
  allCategories?: string[];
  avgCostByProduct?: Record<string, number>;
}

export default function ProductsPage() {
  const toast = useToast();

  const initialCache = getQueryCache<ProductsCacheEntry>(
    buildQueryCacheKey("products", { page: 1, limit: 10 })
  );

  const [products, setProducts] = useState<Product[]>(
    () => initialCache?.products ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [allCategories, setAllCategories] = useState<string[]>(
    () => initialCache?.allCategories ?? []
  );
  const [avgCostByProduct, setAvgCostByProduct] = useState<
    Record<string, number>
  >(() => initialCache?.avgCostByProduct ?? {});
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState<UnitType>("PCS");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [description, setDescription] = useState("");

  // Delete confirmation modal (OWNER only)
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteLockRef = useRef(false);

  // Product Available Units Modal (GET /products/:id)
  const [inspectedProduct, setInspectedProduct] = useState<
    (Product & { inventoryItems?: InventoryUnit[] }) | null
  >(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("products", {
        page,
        limit: pageSize,
        search: debouncedQuery || undefined,
        category: selectedCategory !== "ALL" ? selectedCategory : undefined,
      }),
    [page, pageSize, debouncedQuery, selectedCategory]
  );

  const computeAvgCostMap = useCallback((invList: InventoryUnit[]) => {
    const totals = new Map<string, { costSum: number; qtySum: number }>();
    for (const u of invList) {
      const qty = Number(u.quantity ?? 0);
      const price = Number(u.purchasePrice ?? 0);
      if (qty <= 0 || !Number.isFinite(price)) continue;
      const prev = totals.get(u.productId) ?? { costSum: 0, qtySum: 0 };
      totals.set(u.productId, {
        costSum: prev.costSum + qty * price,
        qtySum: prev.qtySum + qty,
      });
    }
    const map: Record<string, number> = {};
    for (const [pid, { costSum, qtySum }] of totals.entries()) {
      if (qtySum > 0) map[pid] = costSum / qtySum;
    }
    return map;
  }, []);

  const fetchProducts = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [res, invRes] = await Promise.all([
          productService.getAll({
            search: debouncedQuery || undefined,
            category: selectedCategory !== "ALL" ? selectedCategory : undefined,
            page,
            limit: pageSize,
          }),
          inventoryService
            .getAll({ status: "AVAILABLE", limit: 200 })
            .catch(() => ({ data: [] as InventoryUnit[] })),
        ]);
        const list = Array.isArray(res.data) ? res.data : [];
        const resolved = resolvePaginatedList(list, res.meta, page, pageSize);
        const avgMap = computeAvgCostMap(
          Array.isArray(invRes.data) ? invRes.data : []
        );
        setError(null);
        setProducts(resolved.items);
        setMeta(resolved.meta);
        setAvgCostByProduct(avgMap);
        let nextCategories = allCategories;
        if (selectedCategory === "ALL" && !debouncedQuery) {
          nextCategories = dedupeCategories(list);
          setAllCategories(nextCategories);
        }
        setQueryCache<ProductsCacheEntry>(cacheKey, {
          products: resolved.items,
          meta: resolved.meta,
          allCategories: nextCategories,
          avgCostByProduct: avgMap,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load products."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      debouncedQuery,
      selectedCategory,
      page,
      pageSize,
      allCategories,
      cacheKey,
      computeAvgCostMap,
    ]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<ProductsCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setProducts(cached.products);
        setMeta(cached.meta);
        if (cached.avgCostByProduct) {
          setAvgCostByProduct(cached.avgCostByProduct);
        }
        if (cached.allCategories && cached.allCategories.length > 0) {
          setAllCategories(cached.allCategories);
        }
        setLoading(false);
      });
    }
    Promise.all([
      productService.getAll({
        search: debouncedQuery || undefined,
        category: selectedCategory !== "ALL" ? selectedCategory : undefined,
        page,
        limit: pageSize,
      }),
      inventoryService
        .getAll({ status: "AVAILABLE", limit: 200 })
        .catch(() => ({ data: [] as InventoryUnit[] })),
    ])
      .then(([res, invRes]) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        const resolved = resolvePaginatedList(list, res.meta, page, pageSize);
        const avgMap = computeAvgCostMap(
          Array.isArray(invRes.data) ? invRes.data : []
        );
        setError(null);
        setProducts(resolved.items);
        setMeta(resolved.meta);
        setAvgCostByProduct(avgMap);
        let cats: string[] | undefined;
        if (selectedCategory === "ALL" && !debouncedQuery) {
          cats = dedupeCategories(list);
          setAllCategories(cats);
        }
        setQueryCache<ProductsCacheEntry>(cacheKey, {
          products: resolved.items,
          meta: resolved.meta,
          allCategories: cats,
          avgCostByProduct: avgMap,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Failed to load products."),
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
    debouncedQuery,
    selectedCategory,
    page,
    pageSize,
    cacheKey,
    computeAvgCostMap,
  ]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setName("");
    setCategory(selectedCategory !== "ALL" ? selectedCategory : "RAM");
    setUnit("PCS");
    setBrand("");
    setModel("");
    setDescription("");
    setModalOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setName(prod.name);
    setCategory(normalizeCategory(prod.category));
    setUnit(prod.unit || "PCS");
    setBrand(prod.brand || "");
    setModel(prod.model || "");
    setDescription(prod.description || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    const normalizedCat = normalizeCategory(category);
    if (normalizedCat.length < 2) {
      toast.error("Category must be at least 2 characters.");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      if (editingProduct) {
        const res = await productService.update(editingProduct.id, {
          name: name.trim(),
          category: normalizedCat,
          unit,
          brand: brand.trim() || undefined,
          model: model.trim() || undefined,
          description: description.trim() || undefined,
        });
        setProducts((prev) =>
          prev.map((p) =>
            p.id === editingProduct.id ? { ...p, ...res.data } : p
          )
        );
        setAllCategories((prev) =>
          Array.from(new Set([...prev, normalizedCat])).sort((a, b) =>
            a.localeCompare(b)
          )
        );
        setModalOpen(false);
        toast.success(`Updated product "${res.data.name}".`);
      } else {
        const res = await productService.create({
          name: name.trim(),
          category: normalizedCat,
          unit,
          brand: brand.trim() || undefined,
          model: model.trim() || undefined,
          description: description.trim() || undefined,
        });
        setProducts((prev) => [
          { ...res.data, stock: { totalAvailable: 0, new: 0, used: 0 } },
          ...prev,
        ]);
        setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
        setAllCategories((prev) =>
          Array.from(new Set([...prev, normalizedCat])).sort((a, b) =>
            a.localeCompare(b)
          )
        );
        setModalOpen(false);
        toast.success(`Added product "${res.data.name}".`);
      }
      void fetchProducts(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to save product."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteLockRef.current || deleting) return;
    const target = deleteTarget;
    const previousProducts = products;
    const previousMeta = meta;

    deleteLockRef.current = true;
    setDeleting(true);
    // Optimistically remove immediately and close dialog
    setProducts((prev) => prev.filter((p) => p.id !== target.id));
    setMeta((prev) => ({
      ...prev,
      total: Math.max(0, prev.total - 1),
    }));
    setDeleteTarget(null);

    try {
      await productService.remove(target.id);
      toast.success(`Deleted product "${target.name}".`);
      void fetchProducts(true);
    } catch (err) {
      // Roll back optimistic removal on backend failure
      setProducts(previousProducts);
      setMeta(previousMeta);
      const raw = getActionErrorMessage(err, "Cannot delete product.");
      const isConstraint =
        /foreign key|constraint|referenced|inventory|purchase/i.test(raw) ||
        (err instanceof ApiError && (err.status === 409 || err.status === 400 || err.status === 500));
      toast.error(
        isConstraint
          ? "Cannot delete this product because it already has serialized inventory or purchase history."
          : raw
      );
    } finally {
      deleteLockRef.current = false;
      setDeleting(false);
    }
  };

  const handleInspectProduct = async (id: string) => {
    setInspectedProduct(null);
    setInspectLoading(true);
    try {
      const res = await productService.getById(id);
      setInspectedProduct(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load product units."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const stats = useMemo(() => {
    const totalAvailable = products.reduce(
      (sum, p) => sum + (p.stock?.totalAvailable ?? 0),
      0
    );
    const totalNew = products.reduce((sum, p) => sum + (p.stock?.new ?? 0), 0);
    const totalUsed = products.reduce(
      (sum, p) => sum + (p.stock?.used ?? 0),
      0
    );
    return {
      totalProducts: meta.total > 0 ? meta.total : products.length,
      totalAvailable,
      totalNew,
      totalUsed,
    };
  }, [products, meta.total]);

  return (
    <AppShell
      title="Products"
      titleMuted="Catalog"
      subtitle="Manage computer parts catalog, models, and available stock levels"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void fetchProducts(false)}
            aria-label="Refresh products"
            title="Refresh products"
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
            <PackagePlus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Add Product</span>
          </button>
        </div>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchProducts(false)}
        />
      )}

      {/* Dynamic KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-3.5 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-emerald-100/85">
            Total Products
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.totalProducts} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Available Stock
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.totalAvailable} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            NEW Units
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber value={stats.totalNew} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            USED Units
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-zinc-700">
            <AnimatedNumber value={stats.totalUsed} />
          </div>
        </div>
      </div>

      {/* Search, Category Pills & View Toggle */}
      <div className="space-y-2.5">
        <div className="gsap-bento-card bento-card p-3 sm:p-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#F5F6F8] px-3 py-1.5 sm:px-3.5 sm:py-2 border border-zinc-200/60 min-w-0 flex-1 sm:max-w-xs">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, brand, model..."
              className="flex-1 bg-transparent text-xs text-zinc-800 outline-none min-w-0"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#F5F6F8] p-1 border border-zinc-200/70">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid cards view"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-[#0D7A47] text-white"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Compact table view"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                viewMode === "table"
                  ? "bg-[#0D7A47] text-white"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Table</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {allCategories.length > 0 &&
            (["ALL", ...allCategories] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-[#0D7A47] text-white shadow-xs"
                    : "bg-white text-zinc-600 border border-zinc-200/70 hover:text-zinc-900"
                }`}
              >
                {cat === "ALL" ? "All Parts" : cat}
              </button>
            ))}
        </div>
      </div>

      {/* Create / Edit Product Modal */}
      <AnimatedModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? "Edit Product" : "Add New Product"}
        subtitle={
          editingProduct
            ? `Updating ${editingProduct.name}`
            : "Register a computer part or hardware SKU in the catalog"
        }
        icon={<PackagePlus className="h-4 w-4" />}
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
                placeholder="Samsung 990 Pro 1TB"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={category}
                onChange={(e) => setCategory(e.target.value.toUpperCase())}
                placeholder="SSD / RAM / GPU / CPU"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm uppercase outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PART_CATEGORIES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCategory(preset)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  normalizeCategory(category) === preset
                    ? "bg-[#0D7A47] text-white"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Unit
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as UnitType)}
                aria-label="Unit of Measure"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="PCS">PCS (Piece)</option>
                <option value="KG">KG (Kilogram)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Samsung"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="MZ-V9P1T0"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="NVMe Gen4 PCIe M.2"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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
                  : editingProduct
                    ? "Update Product"
                    : "Save Product"}
              </span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Delete Confirmation Modal */}
      <AnimatedModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Product"
        subtitle="Confirm catalog item removal"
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
              ? Products with existing serialized units or purchase history
              cannot be deleted.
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
                <span>{deleting ? "Deleting..." : "Delete Product"}</span>
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Product Available Stock Inspector Modal */}
      <AnimatedModal
        open={Boolean(inspectedProduct) || inspectLoading}
        onClose={() => setInspectedProduct(null)}
        title={inspectedProduct?.name || "Available Stock"}
        subtitle={
          inspectedProduct
            ? `${normalizeCategory(inspectedProduct.category)}${
                inspectedProduct.brand ? ` · ${inspectedProduct.brand}` : ""
              }${inspectedProduct.model ? ` (${inspectedProduct.model})` : ""}`
            : "Loading available stock..."
        }
        icon={<Boxes className="h-4 w-4" />}
      >
        {inspectLoading && !inspectedProduct ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading available units...
          </p>
        ) : inspectedProduct ? (
          <div className="space-y-3.5">
            {inspectedProduct.description && (
              <p className="text-xs text-zinc-500">
                {inspectedProduct.description}
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-zinc-700">
                Available Stock Entries (
                {inspectedProduct.inventoryItems?.length ?? 0})
              </p>
              <Link
                href={`/inventory?productId=${inspectedProduct.id}`}
                onClick={() => setInspectedProduct(null)}
                className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d7eee2]"
              >
                <span>View All in Inventory</span>
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2 thin-scrollbar">
              {!inspectedProduct.inventoryItems ||
              inspectedProduct.inventoryItems.length === 0 ? (
                <div className="rounded-xl bg-[#F8F9FA] py-6 px-4 text-center space-y-2">
                  <p className="text-xs text-zinc-500">
                    No available units in stock right now.
                  </p>
                  <Link
                    href="/purchases/new"
                    onClick={() => setInspectedProduct(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7A47] hover:underline"
                  >
                    <span>Record a Purchase to restock →</span>
                  </Link>
                </div>
              ) : (
                inspectedProduct.inventoryItems.map((unit) => {
                  const qty = Math.max(0, Number(unit.quantity ?? 0));
                  const unitCost = Number(unit.purchasePrice || 0);
                  return (
                    <div
                      key={unit.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 tabular-nums">
                            {qty} {unit.unit || inspectedProduct.unit || "PCS"} available
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                          Unit Cost: ৳{unitCost.toFixed(2)}
                        </p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <span className="font-semibold text-zinc-900">
                          ৳
                          {(unitCost * qty).toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                        <p className="text-[10.5px] text-zinc-400">
                          Total Value
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Catalog Display (Grid Cards or Compact Table) */}
      {viewMode === "grid" ? (
        loading && products.length === 0 ? (
          <CardGridSkeleton count={6} />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {products.length === 0 ? (
            <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
              No products match your filter.
            </div>
          ) : (
            products.map((prod) => {
              const totalAvail = prod.stock?.totalAvailable ?? 0;
              const isOutOfStock = totalAvail === 0;
              const unitLabel = prod.unit || "PCS";
              const avgCost = Number(
                prod.avgCost ??
                  prod.averageCost ??
                  prod.stock?.avgCost ??
                  prod.stock?.averageCost ??
                  avgCostByProduct[prod.id] ??
                  0
              );
              const totalStockValue = Number(
                prod.stock?.totalValue ?? avgCost * totalAvail
              );
              return (
                <div
                  key={prod.id}
                  className={`gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4 ${
                    isOutOfStock ? "border-amber-200/80" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          isOutOfStock
                            ? "bg-amber-50 text-amber-600"
                            : "bg-[#E7F4ED] text-[#0D7A47]"
                        }`}
                      >
                        <Tag className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-[15px] font-semibold text-zinc-900 truncate">
                            {prod.name}
                          </h3>
                          {isOutOfStock && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Out of Stock
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5 truncate">
                          {normalizeCategory(prod.category)}
                          {prod.brand ? ` · ${prod.brand}` : ""}
                          {prod.model ? ` (${prod.model})` : ""}
                        </p>
                        {prod.description && (
                          <p className="text-[11.5px] text-zinc-400 mt-1 line-clamp-2">
                            {prod.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(prod)}
                        aria-label={`Edit ${prod.name}`}
                        className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(prod)}
                        aria-label={`Delete ${prod.name}`}
                        className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      <span
                        className={`font-semibold ${
                          isOutOfStock ? "text-amber-700" : "text-zinc-900"
                        }`}
                      >
                        {totalAvail} {unitLabel}
                      </span>
                      <span className="rounded-full bg-[#F5F6F8] px-2 py-0.5 text-[10.5px] font-medium text-zinc-600">
                        Avg Cost: ৳{avgCost.toFixed(2)}
                      </span>
                      <span className="text-[11px] font-semibold text-[#0D7A47]">
                        Val: ৳
                        {totalStockValue.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleInspectProduct(prod.id)}
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Units</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
        )
      ) : (
        <div className="gsap-bento-card bento-card p-4 sm:p-6 min-w-0">
          {/* Mobile Compact Table Rows (< sm) */}
          <div className="sm:hidden divide-y divide-zinc-100">
            {loading ? (
              <MobileRowsSkeleton count={5} />
            ) : products.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                No products match your filter.
              </p>
            ) : (
              products.map((prod) => {
                const totalAvail = prod.stock?.totalAvailable ?? 0;
                const isOutOfStock = totalAvail === 0;
                const unitLabel = prod.unit || "PCS";
                const avgCost = Number(
                  prod.avgCost ??
                    prod.averageCost ??
                    prod.stock?.avgCost ??
                    prod.stock?.averageCost ??
                    avgCostByProduct[prod.id] ??
                    0
                );
                const totalStockValue = Number(
                  prod.stock?.totalValue ?? avgCost * totalAvail
                );
                return (
                  <div key={prod.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-zinc-900 break-words">
                          {prod.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                          <span className="rounded-full bg-[#F5F6F8] px-2 py-0.5 font-semibold text-zinc-700">
                            {normalizeCategory(prod.category)}
                          </span>
                          {(prod.brand || prod.model) && (
                            <span className="truncate">
                              {prod.brand || "—"}
                              {prod.model ? ` · ${prod.model}` : ""}
                            </span>
                          )}
                        </div>
                        {prod.description && (
                          <p className="mt-1 text-[11px] text-zinc-400 line-clamp-1">
                            {prod.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(prod)}
                          aria-label={`Edit ${prod.name}`}
                          className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(prod)}
                          aria-label={`Delete ${prod.name}`}
                          className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-semibold text-amber-700">
                            <AlertTriangle className="h-3 w-3" />
                            Out of Stock
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#E7F4ED] px-2 py-0.5 font-semibold text-[#0D7A47] tabular-nums">
                            {totalAvail} {unitLabel}
                          </span>
                        )}
                        <span className="rounded-full bg-[#F5F6F8] px-2 py-0.5 font-medium text-zinc-700 tabular-nums">
                          Avg Cost: ৳{avgCost.toFixed(2)}
                        </span>
                        <span className="rounded-full bg-[#E7F4ED]/70 px-2 py-0.5 font-semibold text-[#0D7A47] tabular-nums">
                          Val: ৳
                          {totalStockValue.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleInspectProduct(prod.id)}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Units</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop/Tablet Table (sm+) */}
          <div className="hidden sm:block overflow-x-auto thin-scrollbar">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="text-[11.5px] font-medium text-zinc-400 border-b border-zinc-100">
                  <th className="pb-3">Product</th>
                  <th className="pb-3">Category</th>
                  <th className="pb-3">Brand / Model</th>
                  <th className="pb-3 text-right">Available Qty</th>
                  <th className="pb-3 text-right">Avg Cost</th>
                  <th className="pb-3 text-right">Total Stock Value</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? (
                  <TableRowsSkeleton rows={6} cols={7} />
                ) : products.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-sm text-zinc-400"
                    >
                      No products match your filter.
                    </td>
                  </tr>
                ) : (
                  products.map((prod) => {
                    const totalAvail = prod.stock?.totalAvailable ?? 0;
                    const isOutOfStock = totalAvail === 0;
                    const unitLabel = prod.unit || "PCS";
                    const avgCost = Number(
                      prod.avgCost ??
                        prod.averageCost ??
                        prod.stock?.avgCost ??
                        prod.stock?.averageCost ??
                        avgCostByProduct[prod.id] ??
                        0
                    );
                    const totalStockValue = Number(
                      prod.stock?.totalValue ?? avgCost * totalAvail
                    );
                    return (
                      <tr key={prod.id} className="hover:bg-zinc-50/70">
                        <td className="py-3 pr-4">
                          <p className="text-[13px] font-semibold text-zinc-900">
                            {prod.name}
                          </p>
                          {prod.description && (
                            <p className="text-[11px] text-zinc-400 truncate max-w-xs">
                              {prod.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                            {normalizeCategory(prod.category)}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-xs text-zinc-600">
                          {prod.brand || "—"}
                          {prod.model ? ` · ${prod.model}` : ""}
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {isOutOfStock ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                              <AlertTriangle className="h-3 w-3" />
                              0 {unitLabel}
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#E7F4ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#0D7A47] tabular-nums">
                              {totalAvail} {unitLabel}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-right text-[13px] text-zinc-700 tabular-nums">
                          ৳
                          {avgCost.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-3 pr-4 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                          ৳
                          {totalStockValue.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleInspectProduct(prod.id)}
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Units</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(prod)}
                              aria-label={`Edit ${prod.name}`}
                              className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(prod)}
                              aria-label={`Delete ${prod.name}`}
                              className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
            itemLabel="products"
          />
        </div>
      )}
    </AppShell>
  );
}
