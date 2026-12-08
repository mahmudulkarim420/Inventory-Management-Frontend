"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  Plus,
  RefreshCw,
  Trash2,
  Eye,
  Building2,
  Calendar,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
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

export default function PurchasesPage() {
  const toast = useToast();
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // Live backend filter state
  const [supplierFilter, setSupplierFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create Purchase Modal (multi-item)
  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>([
    { ...EMPTY_ITEM },
  ]);

  // Purchase Inspector Modal (GET /purchases/:id)
  const [inspectedPurchase, setInspectedPurchase] =
    useState<PurchaseOrder | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [pur, sup, prod] = await Promise.all([
          purchaseService.getAll({
            supplierId: supplierFilter || undefined,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          }),
          supplierService.getAll(),
          productService.getAll(),
        ]);
        setError(null);
        setPurchases(Array.isArray(pur.data) ? pur.data : []);
        setSuppliers(Array.isArray(sup.data) ? sup.data : []);
        setProducts(Array.isArray(prod.data) ? prod.data : []);
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load purchases.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supplierFilter, startDate, endDate]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      purchaseService.getAll({
        supplierId: supplierFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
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
  }, [supplierFilter, startDate, endDate]);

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await purchaseService.create({
        supplierId,
        invoiceNumber: invoiceNumber.trim() || undefined,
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
      setPurchases((prev) => [
        {
          ...res.data,
          _count: { items: res.data.items?.length ?? draftItems.length },
        },
        ...prev,
      ]);
      setInvoiceNumber("");
      setNotes("");
      setDraftItems([{ ...EMPTY_ITEM }]);
      setShowForm(false);
      toast.success(
        `Purchase recorded (${draftItems.length} serialized unit${
          draftItems.length > 1 ? "s" : ""
        } added to stock).`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save purchase."
      );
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
      orderCount: purchases.length,
      totalUnits,
    };
  }, [purchases]);

  return (
    <AppShell
      title="Purchases"
      titleMuted="Inbound"
      subtitle="Supplier purchase orders & serialized stock intake (/api/v1/purchases)"
      actions={
        <>
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            aria-label="Refresh purchases"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Purchase</span>
          </button>
        </>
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="gsap-bento-card rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Total Purchase Spend
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold">
            <AnimatedNumber value={stats.totalSpend} decimals={2} prefix="৳" />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Purchase Orders
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.orderCount} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Units Purchased
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-[#0D7A47]">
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                Invoice # (optional)
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="PUR-2026-01"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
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
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-700">
                Serialized Units ({draftItems.length})
              </p>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [...prev, { ...EMPTY_ITEM }])
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Unit</span>
              </button>
            </div>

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
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={item.serialNumber}
                      onChange={(e) =>
                        updateDraftItem(idx, { serialNumber: e.target.value })
                      }
                      placeholder="Serial Number (e.g. SN-1001)"
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                    />
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 items-center">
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
                      placeholder="Cost BDT"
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
                    {draftItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Remove item row"
                        className="justify-self-end rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
            <p className="text-xs text-zinc-500">
              Order Total:{" "}
              <strong className="text-sm text-zinc-900 tabular-nums">
                ৳{draftTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}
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
                className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
              >
                Save Purchase
              </button>
            </div>
          </div>
        </form>
      </AnimatedModal>

      {/* Purchase Details Inspector Modal (GET /purchases/:id) */}
      <AnimatedModal
        open={Boolean(inspectedPurchase) || inspectLoading}
        onClose={() => setInspectedPurchase(null)}
        title={
          inspectedPurchase?.invoiceNumber ||
          (inspectedPurchase
            ? `Order #${inspectedPurchase.id.slice(0, 8)}`
            : "Purchase Order")
        }
        subtitle={
          inspectedPurchase?.supplier?.name || "Loading purchase details..."
        }
        icon={<ArrowDownLeft className="h-4 w-4" />}
      >
        {inspectLoading && !inspectedPurchase ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading purchase order items...
          </p>
        ) : inspectedPurchase ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F7F8FA] p-3.5">
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  <span>Supplier</span>
                </p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {inspectedPurchase.supplier?.name || "—"}
                </p>
              </div>
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>Date &amp; Total</span>
                </p>
                <p className="mt-0.5 font-semibold text-[#0D7A47] tabular-nums">
                  {new Date(inspectedPurchase.purchaseDate).toLocaleDateString()}{" "}
                  · ৳
                  {Number(inspectedPurchase.totalAmount).toLocaleString(
                    "en-US",
                    { minimumFractionDigits: 2 }
                  )}
                </p>
              </div>
            </div>

            {inspectedPurchase.notes && (
              <p className="text-zinc-500">Notes: {inspectedPurchase.notes}</p>
            )}

            <div className="space-y-2 max-h-56 overflow-y-auto thin-scrollbar">
              <p className="font-semibold text-zinc-700">
                Purchased Units ({inspectedPurchase.items?.length ?? 0})
              </p>
              {(inspectedPurchase.items || []).map((unit) => (
                <div
                  key={unit.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-zinc-900">
                      {unit.product?.name || "Hardware Unit"}
                    </p>
                    <p className="font-mono text-[11px] text-[#0D7A47]">
                      {unit.serialNumber} · {unit.condition} ({unit.status})
                    </p>
                  </div>
                  <span className="font-semibold text-zinc-900 tabular-nums">
                    ৳{Number(unit.purchasePrice).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Purchases List + Server-Side Filters */}
      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-zinc-100">
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            aria-label="Filter by supplier"
            className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3.5 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-[#0D7A47]"
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3 py-1.5 text-xs text-zinc-700 outline-none"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3 py-1.5 text-xs text-zinc-700 outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              Loading purchases...
            </p>
          ) : purchases.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No purchase orders match your filters.
            </p>
          ) : (
            purchases.map((p) => (
              <div
                key={p.id}
                onClick={() => void handleInspect(p.id)}
                className="flex items-center justify-between rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-zinc-900 truncate">
                    {p.invoiceNumber || `Order #${p.id.slice(0, 8)}`}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {p.supplier?.name || p.supplierId} ·{" "}
                    {p._count?.items ?? p.items?.length ?? 0} units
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
            ))
          )}
        </div>

        {/* Desktop/Tablet Table (sm+) */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[580px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Supplier</th>
                <th className="pb-3">Units</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Total Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    Loading purchases...
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No purchase orders match your filters.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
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
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-zinc-900">
                          <span>{p.invoiceNumber || p.id.slice(0, 8)}</span>
                          <Eye className="h-3.5 w-3.5 text-zinc-400" />
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-600">
                      {p.supplier?.name || p.supplierId}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-zinc-700">
                      {p._count?.items ?? p.items?.length ?? 0} units
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {new Date(p.purchaseDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                      ৳
                      {Number(p.totalAmount).toLocaleString("en-US", {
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
    </AppShell>
  );
}
