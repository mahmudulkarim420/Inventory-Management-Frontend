"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  PackagePlus,
  Search,
  Trash2,
  Tag,
  Pencil,
  Eye,
  RefreshCw,
  Building2,
  UserCheck,
  Calendar,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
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

export default function InventoryPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"units" | "products">("units");
  const [units, setUnits] = useState<InventoryUnit[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // Live backend filter state
  const [statusFilter, setStatusFilter] = useState<"ALL" | ItemStatus>("ALL");
  const [conditionFilter, setConditionFilter] = useState<
    "ALL" | ProductCondition
  >("ALL");
  const [productFilter, setProductFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodCategory, setProdCategory] = useState("");
  const [prodBrand, setProdBrand] = useState("");
  const [prodModel, setProdModel] = useState("");
  const [prodDescription, setProdDescription] = useState("");

  // Unit Serial Inspector Modal
  const [inspectedUnit, setInspectedUnit] = useState<InventoryUnit | null>(
    null
  );
  const [inspectLoading, setInspectLoading] = useState(false);

  // Debounce search query for server-side filtering
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchInventoryAndProducts = useCallback(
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
          productService.getAll({
            search: debouncedSearch || undefined,
          }),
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
      productService.getAll({
        search: debouncedSearch || undefined,
      }),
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

  const handleInspectUnit = async (serialNumber: string) => {
    setInspectLoading(true);
    try {
      const res = await inventoryService.getBySerial(serialNumber);
      setInspectedUnit(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load unit details."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    status: "AVAILABLE" | "DAMAGED"
  ) => {
    try {
      await inventoryService.updateStatus(id, status);
      setUnits((prev) =>
        prev.map((u) => (u.id === id ? { ...u, status } : u))
      );
      toast.success(`Updated unit status to ${status}.`);
      void fetchInventoryAndProducts(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update unit status."
      );
    }
  };

  const openCreateProductModal = () => {
    setEditingProduct(null);
    setProdName("");
    setProdCategory("");
    setProdBrand("");
    setProdModel("");
    setProdDescription("");
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setProdName(prod.name);
    setProdCategory(prod.category);
    setProdBrand(prod.brand || "");
    setProdModel(prod.model || "");
    setProdDescription(prod.description || "");
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        const res = await productService.update(editingProduct.id, {
          name: prodName,
          category: prodCategory,
          brand: prodBrand || undefined,
          model: prodModel || undefined,
          description: prodDescription || undefined,
        });
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProduct.id ? { ...p, ...res.data } : p))
        );
        toast.success(`Updated product "${res.data.name}".`);
      } else {
        const res = await productService.create({
          name: prodName,
          category: prodCategory,
          brand: prodBrand || undefined,
          model: prodModel || undefined,
          description: prodDescription || undefined,
        });
        setProducts((prev) => [
          { ...res.data, stock: { totalAvailable: 0, new: 0, used: 0 } },
          ...prev,
        ]);
        toast.success(`Created product "${res.data.name}".`);
      }
      setProductModalOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save product."
      );
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await productService.remove(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      toast.success("Product deleted successfully.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Delete requires OWNER role."
      );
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
      total: units.length,
      available: available.length,
      sold: sold.length,
      damaged: damaged.length,
      availableValue,
    };
  }, [units]);

  return (
    <AppShell
      title="Inventory"
      titleMuted="& Products"
      subtitle="Live serialized stock units (/inventory) and product catalog (/products)"
      actions={
        <>
          <div className="flex rounded-full bg-white p-1 border border-zinc-200/80">
            <button
              type="button"
              onClick={() => setTab("units")}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors ${
                tab === "units"
                  ? "bg-[#0D7A47] text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Serialized Units ({units.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("products")}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors ${
                tab === "products"
                  ? "bg-[#0D7A47] text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Products ({products.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void fetchInventoryAndProducts(false)}
            aria-label="Refresh inventory"
            className="inline-flex items-center justify-center rounded-full bg-white h-9 w-9 text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={openCreateProductModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white shadow-xs hover:bg-[#096138] transition-colors cursor-pointer"
          >
            <PackagePlus className="h-4 w-4" />
            <span>New Product</span>
          </button>
        </>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchInventoryAndProducts(false)}
        />
      )}

      {/* Dynamic Backend KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gsap-bento-card rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Available Stock Value
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold">
            <AnimatedNumber
              value={stats.availableValue}
              decimals={2}
              prefix="৳"
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Available Units
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.available} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">Sold Units</p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.sold} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Damaged Units
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber value={stats.damaged} />
          </div>
        </div>
      </div>

      {/* Create / Edit Product Modal */}
      <AnimatedModal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? "Edit Product" : "Add New Product"}
        subtitle={
          editingProduct
            ? `Updating ${editingProduct.name}`
            : "Create a hardware SKU in the product catalog"
        }
        icon={<PackagePlus className="h-4 w-4" />}
      >
        <form onSubmit={handleSaveProduct} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Product Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Kingston Fury 16GB"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                placeholder="RAM / SSD / CPU"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="Kingston"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Model
              </label>
              <input
                type="text"
                value={prodModel}
                onChange={(e) => setProdModel(e.target.value)}
                placeholder="KF432C16BB/16"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Description
              </label>
              <input
                type="text"
                value={prodDescription}
                onChange={(e) => setProdDescription(e.target.value)}
                placeholder="DDR5 6000MHz Kit"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              {editingProduct ? "Update Product" : "Save Product"}
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Serialized Unit Lifecycle Inspector Modal */}
      <AnimatedModal
        open={Boolean(inspectedUnit) || inspectLoading}
        onClose={() => setInspectedUnit(null)}
        title={inspectedUnit?.serialNumber || "Unit Details"}
        subtitle={
          inspectedUnit?.product?.name || "Serialized unit purchase & sale trail"
        }
        icon={<Boxes className="h-4 w-4" />}
      >
        {inspectLoading && !inspectedUnit ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading unit history...
          </p>
        ) : inspectedUnit ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-2xl bg-[#F7F8FA] p-3.5">
              <div>
                <p className="text-zinc-400">Condition</p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {inspectedUnit.condition}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">Status</p>
                <p className="mt-0.5 font-semibold text-[#0D7A47]">
                  {inspectedUnit.status}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">Purchase Cost</p>
                <p className="mt-0.5 font-semibold text-zinc-900 tabular-nums">
                  ৳{Number(inspectedUnit.purchasePrice).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            {inspectedUnit.purchase && (
              <div className="rounded-2xl border border-zinc-200/70 p-3.5 space-y-1.5">
                <p className="font-semibold text-zinc-800 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#0D7A47]" />
                  <span>Inbound Purchase</span>
                </p>
                <p className="text-zinc-500">
                  Supplier:{" "}
                  <span className="font-medium text-zinc-800">
                    {inspectedUnit.purchase.supplier?.name || "Unknown"}
                  </span>
                </p>
                <p className="text-zinc-500 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>
                    {new Date(
                      inspectedUnit.purchase.purchaseDate
                    ).toLocaleDateString()}
                  </span>
                </p>
              </div>
            )}

            {inspectedUnit.saleItem?.sale && (
              <div className="rounded-2xl border border-emerald-200/70 bg-[#EFF8F3]/60 p-3.5 space-y-1.5">
                <p className="font-semibold text-[#0D7A47] flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>
                    Sold · {inspectedUnit.saleItem.sale.invoiceNumber}
                  </span>
                </p>
                <p className="text-zinc-600">
                  Customer:{" "}
                  <span className="font-medium text-zinc-900">
                    {inspectedUnit.saleItem.sale.customer?.name} (
                    {inspectedUnit.saleItem.sale.customer?.phone})
                  </span>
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

      {tab === "units" ? (
        <div className="gsap-bento-card bento-card p-5 sm:p-6">
          {/* Dynamic Server-Side Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-zinc-100">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="flex items-center gap-2 rounded-full bg-[#F5F6F8] px-3.5 py-2 border border-zinc-200/60 w-full sm:w-72">
                <Search className="h-4 w-4 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search serial number or product..."
                  className="flex-1 bg-transparent text-xs text-zinc-800 outline-none"
                />
              </div>

              <select
                value={productFilter}
                onChange={(e) => setProductFilter(e.target.value)}
                aria-label="Filter by product"
                className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3.5 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-[#0D7A47]"
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-full bg-[#F5F6F8] p-1">
                {(["ALL", "NEW", "USED"] as const).map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => setConditionFilter(cond)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      conditionFilter === cond
                        ? "bg-white text-zinc-900 shadow-2xs"
                        : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    {cond}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                {(["ALL", "AVAILABLE", "SOLD", "DAMAGED"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full px-3 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors ${
                      statusFilter === st
                        ? "bg-[#0D7A47] text-white"
                        : "bg-[#F5F6F8] text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile Cards (< sm) */}
          <div className="mt-4 space-y-2.5 sm:hidden">
            {loading ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                Loading inventory units...
              </p>
            ) : units.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                No inventory units match your filters.
              </p>
            ) : (
              units.map((unit) => (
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
                    <span className="text-[13px] font-semibold text-zinc-900 tabular-nums shrink-0">
                      ৳{Number(unit.purchasePrice).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500">
                      {unit.condition}
                      {unit.purchase?.supplier?.name
                        ? ` · ${unit.purchase.supplier.name}`
                        : ""}
                    </span>
                    {unit.status === "SOLD" ? (
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                        SOLD
                      </span>
                    ) : (
                      <select
                        value={unit.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            unit.id,
                            e.target.value as "AVAILABLE" | "DAMAGED"
                          )
                        }
                        className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 outline-none"
                      >
                        <option value="AVAILABLE">AVAILABLE</option>
                        <option value="DAMAGED">DAMAGED</option>
                      </select>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop/Tablet Table (sm+) */}
          <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="text-[11.5px] font-medium text-zinc-400">
                  <th className="pb-3">Serial Number</th>
                  <th className="pb-3">Product</th>
                  <th className="pb-3">Supplier</th>
                  <th className="pb-3">Condition</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Purchase Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-sm text-zinc-400"
                    >
                      Loading inventory units...
                    </td>
                  </tr>
                ) : units.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-sm text-zinc-400"
                    >
                      No inventory units match your filters.
                    </td>
                  </tr>
                ) : (
                  units.map((unit) => (
                    <tr key={unit.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() =>
                            void handleInspectUnit(unit.serialNumber)
                          }
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                          title="Inspect unit purchase & sale trail"
                        >
                          <span>{unit.serialNumber}</span>
                          <Eye className="h-3.5 w-3.5 opacity-70" />
                        </button>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E7F4ED] text-[#0D7A47]">
                            <Boxes className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-[13px] font-medium text-zinc-900">
                              {unit.product?.name || unit.productId}
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              {unit.product?.category || "Hardware"}
                              {unit.product?.brand
                                ? ` · ${unit.product.brand}`
                                : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-zinc-600">
                        {unit.purchase?.supplier?.name || "—"}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-zinc-600">
                        {unit.condition}
                      </td>
                      <td className="py-3 pr-4">
                        {unit.status === "SOLD" ? (
                          <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
                            SOLD
                          </span>
                        ) : (
                          <select
                            value={unit.status}
                            onChange={(e) =>
                              void handleStatusChange(
                                unit.id,
                                e.target.value as "AVAILABLE" | "DAMAGED"
                              )
                            }
                            className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 outline-none focus:border-[#0D7A47]"
                          >
                            <option value="AVAILABLE">AVAILABLE</option>
                            <option value="DAMAGED">DAMAGED</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ৳
                        {Number(unit.purchasePrice).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {products.length === 0 ? (
            <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
              {loading
                ? "Loading products..."
                : "No products found yet. Click 'New Product' to add one."}
            </div>
          ) : (
            products.map((prod) => (
              <div
                key={prod.id}
                className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                      <Tag className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className="text-[14.5px] font-semibold text-zinc-900">
                        {prod.name}
                      </h3>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {prod.category}
                        {prod.brand ? ` · ${prod.brand}` : ""}
                        {prod.model ? ` (${prod.model})` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditProductModal(prod)}
                      aria-label={`Edit ${prod.name}`}
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(prod.id)}
                      aria-label={`Delete ${prod.name}`}
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live backend stock breakdown */}
                <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <span className="text-zinc-500">
                    Available:{" "}
                    <strong className="text-zinc-900">
                      {prod.stock?.totalAvailable ?? 0}
                    </strong>{" "}
                    <span className="text-zinc-400">
                      (NEW {prod.stock?.new ?? 0} · USED {prod.stock?.used ?? 0})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setProductFilter(prod.id);
                      setTab("units");
                    }}
                    className="font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                  >
                    View Units →
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </AppShell>
  );
}
