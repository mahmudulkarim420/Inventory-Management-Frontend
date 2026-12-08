"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Plus,
  RefreshCw,
  Trash2,
  Eye,
  UserCheck,
  Calendar,
  CreditCard,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  Customer,
  customerService,
  inventoryService,
  InventoryUnit,
  PaymentMethod,
  paymentService,
  SaleInvoice,
  saleService,
} from "@/services/backend";

interface DraftSaleItem {
  serialNumber: string;
  salePrice: string;
}

export default function SalesPage() {
  const toast = useToast();
  const [sales, setSales] = useState<SaleInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [availableUnits, setAvailableUnits] = useState<InventoryUnit[]>([]);

  // Live backend filter state
  const [customerFilter, setCustomerFilter] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create Multi-Item Sale Modal
  const [showForm, setShowForm] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [discount, setDiscount] = useState("0");
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [notes, setNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftSaleItem[]>([
    { serialNumber: "", salePrice: "180" },
  ]);

  // Invoice Detail Inspector Modal (GET /sales/:id)
  const [inspectedSale, setInspectedSale] = useState<SaleInvoice | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("CASH");

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [sal, cus, inv] = await Promise.all([
          saleService.getAll({
            customerId: customerFilter || undefined,
            dueOnly,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          }),
          customerService.getAll(),
          inventoryService.getAll({ status: "AVAILABLE" }),
        ]);
        setError(null);
        setSales(Array.isArray(sal.data) ? sal.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
        setAvailableUnits(Array.isArray(inv.data) ? inv.data : []);
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load sales.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [customerFilter, dueOnly, startDate, endDate]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      saleService.getAll({
        customerId: customerFilter || undefined,
        dueOnly,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
      customerService.getAll(),
      inventoryService.getAll({ status: "AVAILABLE" }),
    ])
      .then(([sal, cus, inv]) => {
        if (!active) return;
        setError(null);
        setSales(Array.isArray(sal.data) ? sal.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
        setAvailableUnits(Array.isArray(inv.data) ? inv.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load sales.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerFilter, dueOnly, startDate, endDate]);

  const handleInspect = async (id: string) => {
    setInspectLoading(true);
    try {
      const res = await saleService.getById(id);
      setInspectedSale(res.data);
      setSettleAmount(String(Number(res.data.dueAmount || 0)));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load invoice details."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const handleSettleDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedSale) return;
    try {
      await paymentService.create({
        saleId: inspectedSale.id,
        amount: Number(settleAmount),
        paymentMethod: settleMethod,
      });
      toast.success(`Payment recorded for ${inspectedSale.invoiceNumber}.`);
      await handleInspect(inspectedSale.id);
      void fetchAll(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to record payment."
      );
    }
  };

  const updateDraftItem = (idx: number, patch: Partial<DraftSaleItem>) => {
    setDraftItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const draftSubTotal = useMemo(
    () =>
      draftItems.reduce((sum, item) => sum + (Number(item.salePrice) || 0), 0),
    [draftItems]
  );
  const draftNetTotal = Math.max(0, draftSubTotal - (Number(discount) || 0));
  const draftDue = Math.max(0, draftNetTotal - (Number(paidAmount) || 0));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await saleService.create({
        customerId,
        discount: Number(discount) || 0,
        paidAmount: Number(paidAmount) || 0,
        paymentMethod,
        notes: notes.trim() || undefined,
        items: draftItems.map((i) => ({
          serialNumber: i.serialNumber.trim(),
          salePrice: Number(i.salePrice),
        })),
      });
      setSales((prev) => [
        {
          ...res.data,
          _count: { items: res.data.items?.length ?? draftItems.length },
        },
        ...prev,
      ]);
      setDraftItems([{ serialNumber: "", salePrice: "180" }]);
      setDiscount("0");
      setPaidAmount("0");
      setNotes("");
      setShowForm(false);
      toast.success(`Created sale invoice ${res.data.invoiceNumber}.`);
      void fetchAll(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create sale."
      );
    }
  };

  const stats = useMemo(() => {
    const revenue = sales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0);
    const collected = sales.reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
    const due = sales.reduce((sum, s) => sum + Number(s.dueAmount || 0), 0);
    return {
      revenue,
      collected,
      due,
      count: sales.length,
    };
  }, [sales]);

  return (
    <AppShell
      title="Sales"
      titleMuted="Invoices"
      subtitle="Outbound serialized sales & customer billing (/api/v1/sales)"
      actions={
        <>
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            aria-label="Refresh sales"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              setPaidAmount(String(draftNetTotal));
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Sale Invoice</span>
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gsap-bento-card rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Total Sales Revenue
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.revenue} decimals={2} prefix="৳" />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Total Collected
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber
              value={stats.collected}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Customer Due
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber
              value={stats.due}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Total Invoices
          </p>
          <div className="mt-1.5 text-[22px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.count} />
          </div>
        </div>
      </div>

      {/* Create Multi-Item Sale Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="New Sale Invoice"
        subtitle="Select available serialized units to bill a customer"
        icon={<ArrowUpRight className="h-4 w-4" />}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Customer
              </label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="">Select customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Warranty / delivery note"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-700">
                Available Units ({availableUnits.length} in stock)
              </p>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    { serialNumber: "", salePrice: "180" },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Unit</span>
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 pr-1 thin-scrollbar">
              {draftItems.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-[1.5fr_1fr_auto] gap-2 items-center rounded-2xl bg-[#F7F8FA] p-2.5 border border-zinc-200/60"
                >
                  <select
                    required
                    value={item.serialNumber}
                    onChange={(e) => {
                      const chosen = availableUnits.find(
                        (u) => u.serialNumber === e.target.value
                      );
                      updateDraftItem(idx, {
                        serialNumber: e.target.value,
                        ...(chosen
                          ? {
                              salePrice: String(
                                Math.round(Number(chosen.purchasePrice) * 1.15)
                              ),
                            }
                          : {}),
                      });
                    }}
                    aria-label="Available serial unit"
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                  >
                    <option value="">Select available serial...</option>
                    {availableUnits.map((u) => (
                      <option key={u.id} value={u.serialNumber}>
                        {u.serialNumber} · {u.product?.name || "Unit"} (Cost: ৳
                        {Number(u.purchasePrice)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={item.salePrice}
                    onChange={(e) =>
                      updateDraftItem(idx, { salePrice: e.target.value })
                    }
                    placeholder="Sale Price"
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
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
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Discount
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Paid Amount
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
              >
                <option value="CASH">CASH</option>
                <option value="BKASH">BKASH</option>
                <option value="NAGAD">NAGAD</option>
                <option value="BANK">BANK</option>
                <option value="CARD">CARD</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-xs">
            <div className="flex items-center gap-3 text-zinc-500">
              <span>
                Net:{" "}
                <strong className="text-zinc-900 tabular-nums">
                  ৳{draftNetTotal.toFixed(2)}
                </strong>
              </span>
              <span>
                Due:{" "}
                <strong className="text-amber-600 tabular-nums">
                  ৳{draftDue.toFixed(2)}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-full px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#0D7A47] px-5 py-2 font-semibold text-white hover:bg-[#096138] cursor-pointer"
              >
                Create Sale
              </button>
            </div>
          </div>
        </form>
      </AnimatedModal>

      {/* Invoice Detail & Quick Due Settlement Modal (GET /sales/:id) */}
      <AnimatedModal
        open={Boolean(inspectedSale) || inspectLoading}
        onClose={() => setInspectedSale(null)}
        title={inspectedSale?.invoiceNumber || "Invoice Details"}
        subtitle={inspectedSale?.customer?.name || "Loading invoice..."}
        icon={<ArrowUpRight className="h-4 w-4" />}
        maxWidthClass="max-w-xl"
      >
        {inspectLoading && !inspectedSale ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading invoice details...
          </p>
        ) : inspectedSale ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-2xl bg-[#F7F8FA] p-3.5">
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <UserCheck className="h-3 w-3" />
                  <span>Customer</span>
                </p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {inspectedSale.customer?.name}
                </p>
              </div>
              <div>
                <p className="text-zinc-400 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>Date</span>
                </p>
                <p className="mt-0.5 font-semibold text-zinc-900">
                  {new Date(inspectedSale.saleDate).toLocaleDateString()}
                </p>
              </div>
              <div>
                <p className="text-zinc-400">Total / Due</p>
                <p className="mt-0.5 font-semibold text-[#0D7A47] tabular-nums">
                  ৳{Number(inspectedSale.totalAmount).toFixed(2)}{" "}
                  <span className="text-amber-600">
                    (৳{Number(inspectedSale.dueAmount).toFixed(2)} due)
                  </span>
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-44 overflow-y-auto thin-scrollbar">
              <p className="font-semibold text-zinc-700">
                Sold Units ({inspectedSale.items?.length ?? 0})
              </p>
              {(inspectedSale.items || []).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-zinc-900">
                      {item.inventoryItem?.product?.name || "Hardware Unit"}
                    </p>
                    <p className="font-mono text-[11px] text-[#0D7A47]">
                      {item.inventoryItem?.serialNumber}
                    </p>
                  </div>
                  <span className="font-semibold text-zinc-900 tabular-nums">
                    ৳{Number(item.salePrice).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            {Number(inspectedSale.dueAmount) > 0 && (
              <form
                onSubmit={handleSettleDue}
                className="rounded-2xl border border-emerald-200/70 bg-[#EFF8F3]/60 p-3.5 space-y-2.5"
              >
                <p className="font-semibold text-[#0D7A47] flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Settle Remaining Due</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    required
                    min={1}
                    max={Number(inspectedSale.dueAmount)}
                    step="0.01"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none"
                  />
                  <select
                    value={settleMethod}
                    onChange={(e) =>
                      setSettleMethod(e.target.value as PaymentMethod)
                    }
                    className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none"
                  >
                    <option value="CASH">CASH</option>
                    <option value="BKASH">BKASH</option>
                    <option value="NAGAD">NAGAD</option>
                    <option value="BANK">BANK</option>
                    <option value="CARD">CARD</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0D7A47] px-3 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
                  >
                    Record Payment
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </AnimatedModal>

      {/* Sales List + Server-Side Filters */}
      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-zinc-100">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              aria-label="Filter by customer"
              className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3.5 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-[#0D7A47]"
            >
              <option value="">All Customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setDueOnly((prev) => !prev)}
              className={`rounded-full px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                dueOnly
                  ? "bg-amber-500 text-white"
                  : "bg-[#F5F6F8] text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Due Only
            </button>
          </div>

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
              Loading sales...
            </p>
          ) : sales.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No sales invoices match your filters.
            </p>
          ) : (
            sales.map((s) => (
              <div
                key={s.id}
                onClick={() => void handleInspect(s.id)}
                className="flex items-center justify-between rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-zinc-900 truncate">
                    {s.invoiceNumber}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {s.customer?.name || s.customerId} ·{" "}
                    {new Date(s.saleDate).toLocaleDateString()}
                  </p>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <p className="text-[13px] font-semibold text-zinc-900 tabular-nums">
                    ৳{Number(s.totalAmount).toFixed(2)}
                  </p>
                  <p className="text-[11px] text-amber-600 tabular-nums">
                    ৳{Number(s.dueAmount).toFixed(2)} due
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop/Tablet Table (sm+) */}
        <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[620px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3">Units</th>
                <th className="pb-3">Date</th>
                <th className="pb-3">Paid / Due</th>
                <th className="pb-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    Loading sales...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No sales invoices match your filters.
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => void handleInspect(s.id)}
                    className="hover:bg-zinc-50/70 cursor-pointer"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-zinc-900">
                          <span>{s.invoiceNumber}</span>
                          <Eye className="h-3.5 w-3.5 text-zinc-400" />
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-600">
                      {s.customer?.name || s.customerId}
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-zinc-700">
                      {s._count?.items ?? s.items?.length ?? 0} units
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {new Date(s.saleDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-xs tabular-nums">
                      <span className="text-[#0D7A47] font-semibold">
                        ৳{Number(s.paidAmount).toFixed(2)}
                      </span>{" "}
                      /{" "}
                      <span className="text-amber-600">
                        ৳{Number(s.dueAmount).toFixed(2)} due
                      </span>
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                      ৳
                      {Number(s.totalAmount).toLocaleString("en-US", {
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
