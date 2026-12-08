"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  Product,
  ProductCondition,
  productService,
  PurchaseOrder,
  purchaseService,
  Supplier,
  supplierService,
} from "@/services/backend";

export default function PurchasesPage() {
  const toast = useToast();
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [condition, setCondition] = useState<ProductCondition>("NEW");
  const [purchasePrice, setPurchasePrice] = useState("120");
  const [invoiceNumber, setInvoiceNumber] = useState("");

  const fetchAll = () => {
    setLoading(true);
    Promise.all([
      purchaseService.getAll(),
      supplierService.getAll(),
      productService.getAll(),
    ])
      .then(([pur, sup, prod]) => {
        setError(null);
        setPurchases(Array.isArray(pur.data) ? pur.data : []);
        setSuppliers(Array.isArray(sup.data) ? sup.data : []);
        setProducts(Array.isArray(prod.data) ? prod.data : []);
      })
      .catch((err) => {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load purchases.",
          auth: isAuth,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      purchaseService.getAll(),
      supplierService.getAll(),
      productService.getAll(),
    ])
      .then(([pur, sup, prod]) => {
        if (!active) return;
        setError(null);
        setPurchases(Array.isArray(pur.data) ? pur.data : []);
        setSuppliers(Array.isArray(sup.data) ? sup.data : []);
        setProducts(Array.isArray(prod.data) ? prod.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load purchases.",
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await purchaseService.create({
        supplierId,
        invoiceNumber: invoiceNumber || undefined,
        items: [
          {
            productId,
            serialNumber,
            condition,
            purchasePrice: Number(purchasePrice),
          },
        ],
      });
      setPurchases((prev) => [res.data, ...prev]);
      setSerialNumber("");
      setInvoiceNumber("");
      setShowForm(false);
      toast.success("Purchase recorded & serialized unit added to stock.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save purchase.");
    }
  };

  return (
    <AppShell
      title="Purchases"
      titleMuted="Inbound"
      subtitle="Supplier purchase orders & serialized stock intake (/api/v1/purchases)"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Purchase</span>
        </button>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={fetchAll}
        />
      )}

      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Record Purchase Order"
        subtitle="Add serialized stock from a supplier"
        icon={<ArrowDownLeft className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Supplier
              </label>
              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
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
                Product
              </label>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Serial Number
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="SN-1001"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ProductCondition)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="NEW">NEW</option>
                <option value="USED">USED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Cost (USD)
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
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
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              Save Purchase
            </button>
          </div>
        </form>
      </AnimatedModal>

      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[540px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Total Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-sm text-zinc-400">
                    {loading ? "Loading purchases..." : "No purchase orders found."}
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47]">
                          <ArrowDownLeft className="h-4 w-4" />
                        </span>
                        <span className="text-[13px] font-semibold text-zinc-900">
                          {p.invoiceNumber || p.id.slice(0, 8)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-600">
                      {p.supplier?.name || p.supplierId}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {new Date(p.purchaseDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                      ${Number(p.totalAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
