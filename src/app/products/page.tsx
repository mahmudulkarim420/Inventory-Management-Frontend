"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  PackagePlus,
  Search,
  Tag,
  Trash2,
  Pencil,
  RefreshCw,
  Boxes,
  Eye,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import { InventoryUnit, Product, productService } from "@/services/backend";

export default function ProductsPage() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [description, setDescription] = useState("");

  // Product Detail Modal (GET /products/:id)
  const [inspectedProduct, setInspectedProduct] = useState<
    (Product & { inventoryItems?: InventoryUnit[] }) | null
  >(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Debounce search input for backend query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchProducts = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await productService.getAll({
          search: debouncedQuery || undefined,
          category: selectedCategory !== "ALL" ? selectedCategory : undefined,
        });
        const list = Array.isArray(res.data) ? res.data : [];
        setError(null);
        setProducts(list);
        if (selectedCategory === "ALL" && !debouncedQuery) {
          const cats = Array.from(
            new Set(list.map((p) => p.category).filter(Boolean))
          );
          setAllCategories(cats);
        }
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load products.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedQuery, selectedCategory]
  );

  useEffect(() => {
    let active = true;
    productService
      .getAll({
        search: debouncedQuery || undefined,
        category: selectedCategory !== "ALL" ? selectedCategory : undefined,
      })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setError(null);
        setProducts(list);
        if (selectedCategory === "ALL" && !debouncedQuery) {
          const cats = Array.from(
            new Set(list.map((p) => p.category).filter(Boolean))
          );
          setAllCategories(cats);
        }
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load products.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, selectedCategory]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setName("");
    setCategory("");
    setBrand("");
    setModel("");
    setDescription("");
    setModalOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setName(prod.name);
    setCategory(prod.category);
    setBrand(prod.brand || "");
    setModel(prod.model || "");
    setDescription(prod.description || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        const res = await productService.update(editingProduct.id, {
          name,
          category,
          brand: brand || undefined,
          model: model || undefined,
          description: description || undefined,
        });
        setProducts((prev) =>
          prev.map((p) =>
            p.id === editingProduct.id ? { ...p, ...res.data } : p
          )
        );
        toast.success(`Updated product "${res.data.name}".`);
      } else {
        const res = await productService.create({
          name,
          category,
          brand: brand || undefined,
          model: model || undefined,
          description: description || undefined,
        });
        setProducts((prev) => [
          { ...res.data, stock: { totalAvailable: 0, new: 0, used: 0 } },
          ...prev,
        ]);
        if (res.data.category && !allCategories.includes(res.data.category)) {
          setAllCategories((prev) => [...prev, res.data.category]);
        }
        toast.success(`Added product "${res.data.name}".`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save product."
      );
    }
  };

  const handleDelete = async (id: string) => {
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

  const handleInspectProduct = async (id: string) => {
    setInspectLoading(true);
    try {
      const res = await productService.getById(id);
      setInspectedProduct(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load product details."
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
      totalProducts: products.length,
      totalAvailable,
      totalNew,
      totalUsed,
    };
  }, [products]);

  return (
    <AppShell
      title="Products"
      titleMuted="Catalog"
      subtitle="Master hardware & SKU catalog (/api/v1/products)"
      actions={
        <>
          <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2 border border-zinc-200/80">
            <Search className="h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, brand, model..."
              className="w-40 sm:w-48 bg-transparent text-xs text-zinc-800 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void fetchProducts(false)}
            aria-label="Refresh products"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <PackagePlus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        </>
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gsap-bento-card rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Total Products
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.totalProducts} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Available Stock
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.totalAvailable} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">NEW Units</p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber value={stats.totalNew} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">USED Units</p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-zinc-700">
            <AnimatedNumber value={stats.totalUsed} />
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      {allCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", ...allCategories] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? "bg-[#0D7A47] text-white shadow-xs"
                  : "bg-white text-zinc-600 border border-zinc-200/70 hover:text-zinc-900"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Create / Edit Product Modal */}
      <AnimatedModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? "Edit Product" : "Add New Product"}
        subtitle={
          editingProduct
            ? `Updating ${editingProduct.name}`
            : "Register a hardware item in the master catalog"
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
                onChange={(e) => setCategory(e.target.value)}
                placeholder="SSD"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              Notes
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="NVMe Gen4"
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
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              {editingProduct ? "Update Product" : "Save Product"}
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Product Available Units Inspector Modal */}
      <AnimatedModal
        open={Boolean(inspectedProduct) || inspectLoading}
        onClose={() => setInspectedProduct(null)}
        title={inspectedProduct?.name || "Product Details"}
        subtitle={
          inspectedProduct
            ? `${inspectedProduct.category}${
                inspectedProduct.brand ? ` · ${inspectedProduct.brand}` : ""
              }`
            : "Loading available serialized units..."
        }
        icon={<Boxes className="h-4 w-4" />}
      >
        {inspectLoading && !inspectedProduct ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading available units...
          </p>
        ) : inspectedProduct ? (
          <div className="space-y-3">
            {inspectedProduct.description && (
              <p className="text-xs text-zinc-500">
                {inspectedProduct.description}
              </p>
            )}
            <p className="text-xs font-semibold text-zinc-700">
              Available Serialized Units (
              {inspectedProduct.inventoryItems?.length ?? 0})
            </p>
            <div className="max-h-60 overflow-y-auto space-y-2 thin-scrollbar">
              {!inspectedProduct.inventoryItems ||
              inspectedProduct.inventoryItems.length === 0 ? (
                <p className="rounded-xl bg-[#F8F9FA] py-5 text-center text-xs text-zinc-400">
                  No available units in stock. Record a purchase to add units.
                </p>
              ) : (
                inspectedProduct.inventoryItems.map((unit) => (
                  <div
                    key={unit.id}
                    className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-semibold text-[#0D7A47]">
                        {unit.serialNumber}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {unit.condition} ·{" "}
                        {new Date(unit.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      ৳
                      {Number(unit.purchasePrice).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Dynamic Product Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {products.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            {loading ? "Loading products..." : "No products match your filter."}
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
                    <h3 className="text-[15px] font-semibold text-zinc-900">
                      {prod.name}
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {prod.category}
                      {prod.brand ? ` · ${prod.brand}` : ""}
                      {prod.model ? ` (${prod.model})` : ""}
                    </p>
                    {prod.description && (
                      <p className="text-[11.5px] text-zinc-400 mt-1">
                        {prod.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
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
                    onClick={() => void handleDelete(prod.id)}
                    aria-label={`Delete ${prod.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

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
                  onClick={() => void handleInspectProduct(prod.id)}
                  className="inline-flex items-center gap-1 font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Units</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}
