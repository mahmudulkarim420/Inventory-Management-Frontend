"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Boxes,
  PackagePlus,
  Search,
  Trash2,
  Tag,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  inventoryService,
  InventoryUnit,
  ItemStatus,
  Product,
  productService,
} from "@/services/backend";

export default function InventoryPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"units" | "products">("units");
  const [units, setUnits] = useState<InventoryUnit[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | ItemStatus>("ALL");
  const [serialQuery, setSerialQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create Product Form
  const [showProductForm, setShowProductForm] = useState(false);
  const [prodName, setProdName] = useState("");
  const [prodCategory, setProdCategory] = useState("");
  const [prodBrand, setProdBrand] = useState("");
  const [prodModel, setProdModel] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, prodRes] = await Promise.all([
        inventoryService.getAll(),
        productService.getAll(),
      ]);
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
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([inventoryService.getAll(), productService.getAll()])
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
  }, []);

  const handleSerialLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialQuery.trim()) {
      void loadData();
      return;
    }
    try {
      const res = await inventoryService.getBySerial(serialQuery.trim());
      setUnits(res.data ? [res.data] : []);
      setError(null);
      toast.info(`Found serial ${serialQuery.trim()}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Serial number not found."
      );
    }
  };

  const handleStatusChange = async (id: string, status: ItemStatus) => {
    try {
      await inventoryService.updateStatus(id, status);
      setUnits((prev) =>
        prev.map((u) => (u.id === id ? { ...u, status } : u))
      );
      toast.success(`Updated unit status to ${status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await productService.create({
        name: prodName,
        category: prodCategory,
        brand: prodBrand || undefined,
        model: prodModel || undefined,
      });
      setProducts((prev) => [res.data, ...prev]);
      setProdName("");
      setProdCategory("");
      setProdBrand("");
      setProdModel("");
      setShowProductForm(false);
      toast.success(`Created product "${res.data.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create product.");
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await productService.remove(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      toast.success("Product deleted successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete requires OWNER role.");
    }
  };

  const filteredUnits = units.filter((u) =>
    statusFilter === "ALL" ? true : u.status === statusFilter
  );

  return (
    <AppShell
      title="Inventory"
      titleMuted="& Products"
      subtitle="Serialized stock units (/inventory) and product catalog (/products)"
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
            onClick={() => setShowProductForm(true)}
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
          onRetry={() => void loadData()}
        />
      )}

      <AnimatedModal
        open={showProductForm}
        onClose={() => setShowProductForm(false)}
        title="Add New Product"
        subtitle="Create a hardware SKU in the product catalog"
        icon={<PackagePlus className="h-4 w-4" />}
      >
        <form onSubmit={handleCreateProduct} className="space-y-3.5">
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
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowProductForm(false)}
              className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              Save Product
            </button>
          </div>
        </form>
      </AnimatedModal>

      {tab === "units" ? (
        <div className="gsap-bento-card bento-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-100">
            <form
              onSubmit={handleSerialLookup}
              className="flex items-center gap-2 rounded-full bg-[#F5F6F8] px-3.5 py-2 border border-zinc-200/60 w-full sm:w-80"
            >
              <Search className="h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={serialQuery}
                onChange={(e) => setSerialQuery(e.target.value)}
                placeholder="Lookup exact serial number..."
                className="flex-1 bg-transparent text-xs text-zinc-800 outline-none"
              />
              <button
                type="submit"
                className="text-xs font-semibold text-[#0D7A47] cursor-pointer"
              >
                Find
              </button>
            </form>

            <div className="flex items-center gap-1.5">
              {(["ALL", "AVAILABLE", "SOLD", "DAMAGED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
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

          <div className="mt-4 overflow-x-auto thin-scrollbar">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="text-[11.5px] font-medium text-zinc-400">
                  <th className="pb-3">Serial Number</th>
                  <th className="pb-3">Product</th>
                  <th className="pb-3">Condition</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3 text-right">Purchase Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-zinc-400">
                      Loading inventory units...
                    </td>
                  </tr>
                ) : filteredUnits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-zinc-400">
                      No inventory units found. Record a purchase in Orders to add serialized stock.
                    </td>
                  </tr>
                ) : (
                  filteredUnits.map((unit) => (
                    <tr key={unit.id} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-zinc-900">
                        {unit.serialNumber}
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
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-zinc-600">
                        {unit.condition}
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          value={unit.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              unit.id,
                              e.target.value as ItemStatus
                            )
                          }
                          className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 outline-none focus:border-[#0D7A47]"
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="SOLD">SOLD</option>
                          <option value="DAMAGED">DAMAGED</option>
                        </select>
                      </td>
                      <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ${Number(unit.purchasePrice).toLocaleString("en-US", { minimumFractionDigits: 2 })}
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
              {loading ? "Loading products..." : "No products found yet. Click 'New Product' to add one."}
            </div>
          ) : (
            products.map((prod) => (
              <div
                key={prod.id}
                className="gsap-bento-card bento-card p-5 flex items-start justify-between gap-3"
              >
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
                <button
                  type="button"
                  onClick={() => void handleDeleteProduct(prod.id)}
                  aria-label={`Delete ${prod.name}`}
                  className="rounded-full p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </AppShell>
  );
}
