"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Plus, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  Customer,
  customerService,
  PaymentMethod,
  PaymentRecord,
  paymentService,
  SaleInvoice,
  saleService,
} from "@/services/backend";

export default function PaymentsPage() {
  const toast = useToast();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [dueSales, setDueSales] = useState<SaleInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Live backend filter state
  const [customerFilter, setCustomerFilter] = useState("");
  const [saleFilter, setSaleFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Record Payment Modal
  const [showForm, setShowForm] = useState(false);
  const [saleId, setSaleId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [notes, setNotes] = useState("");

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [pay, sal, cus] = await Promise.all([
          paymentService.getAll({
            customerId: customerFilter || undefined,
            saleId: saleFilter || undefined,
          }),
          saleService.getAll({ dueOnly: true }),
          customerService.getAll(),
        ]);
        setError(null);
        setPayments(Array.isArray(pay.data) ? pay.data : []);
        setDueSales(Array.isArray(sal.data) ? sal.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load payments.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [customerFilter, saleFilter]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      paymentService.getAll({
        customerId: customerFilter || undefined,
        saleId: saleFilter || undefined,
      }),
      saleService.getAll({ dueOnly: true }),
      customerService.getAll(),
    ])
      .then(([pay, sal, cus]) => {
        if (!active) return;
        setError(null);
        setPayments(Array.isArray(pay.data) ? pay.data : []);
        setDueSales(Array.isArray(sal.data) ? sal.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load payments.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerFilter, saleFilter]);

  const selectedDueSale = dueSales.find((s) => s.id === saleId);
  const maxDue = selectedDueSale ? Number(selectedDueSale.dueAmount) : undefined;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await paymentService.create({
        saleId,
        amount: Number(amount),
        paymentMethod,
        notes: notes.trim() || undefined,
      });
      const created = res.data?.payment;
      if (created) {
        setPayments((prev) => [created, ...prev]);
      }
      setSaleId("");
      setAmount("");
      setNotes("");
      setShowForm(false);
      toast.success(
        `Payment recorded for ${
          res.data?.updatedInvoice?.invoiceNumber || "invoice"
        }.`
      );
      void fetchAll(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to record payment."
      );
    }
  };

  const filteredPayments = useMemo(
    () =>
      payments.filter((p) =>
        methodFilter === "ALL" ? true : p.paymentMethod === methodFilter
      ),
    [payments, methodFilter]
  );

  const stats = useMemo(() => {
    const totalCollected = filteredPayments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );
    const totalDue = dueSales.reduce(
      (sum, s) => sum + Number(s.dueAmount || 0),
      0
    );
    return {
      totalCollected,
      count: filteredPayments.length,
      totalDue,
      dueInvoiceCount: dueSales.length,
    };
  }, [filteredPayments, dueSales]);

  return (
    <AppShell
      title="Payments"
      titleMuted="Ledger"
      subtitle="Customer invoice collections & due settlements (/api/v1/payments)"
      actions={
        <>
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            aria-label="Refresh payments"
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
            <span>Record Payment</span>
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
            Payments Collected
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold">
            <AnimatedNumber
              value={stats.totalCollected}
              decimals={2}
              prefix="৳"
            />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Transactions
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.count} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Pending Customer Due ({stats.dueInvoiceCount} invoices)
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-amber-600">
            <AnimatedNumber
              value={stats.totalDue}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
      </div>

      {/* Record Payment Modal (Due Invoices Only) */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Record Customer Payment"
        subtitle="Settle due balance on an unpaid or partial invoice"
        icon={<CreditCard className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Due Sale Invoice
            </label>
            <select
              required
              value={saleId}
              onChange={(e) => {
                const id = e.target.value;
                setSaleId(id);
                const found = dueSales.find((s) => s.id === id);
                if (found) setAmount(String(Number(found.dueAmount)));
              }}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            >
              <option value="">
                {dueSales.length === 0
                  ? "No pending due invoices"
                  : "Select due invoice"}
              </option>
              {dueSales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.invoiceNumber} · {s.customer?.name || "Customer"} (Due: ৳
                  {Number(s.dueAmount).toFixed(2)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Amount{maxDue !== undefined ? ` (Max ৳${maxDue.toFixed(2)})` : ""}
              </label>
              <input
                type="number"
                required
                min={1}
                max={maxDue}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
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
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="CASH">CASH</option>
                <option value="BKASH">BKASH</option>
                <option value="NAGAD">NAGAD</option>
                <option value="BANK">BANK</option>
                <option value="CARD">CARD</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            />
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
              disabled={dueSales.length === 0}
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
            >
              Save Payment
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Payments List + Server-Side Filters */}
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

            <input
              type="text"
              value={saleFilter}
              onChange={(e) => setSaleFilter(e.target.value)}
              placeholder="Filter by Sale ID..."
              className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] px-3.5 py-2 text-xs text-zinc-700 outline-none focus:border-[#0D7A47]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(["ALL", "CASH", "BKASH", "NAGAD", "BANK", "CARD"] as const).map(
              (m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethodFilter(m)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                    methodFilter === m
                      ? "bg-[#0D7A47] text-white"
                      : "bg-[#F5F6F8] text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {m}
                </button>
              )
            )}
          </div>
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="mt-4 space-y-2.5 sm:hidden">
          {loading ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              Loading payments...
            </p>
          ) : filteredPayments.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              No payments match your filters.
            </p>
          ) : (
            filteredPayments.map((pay) => (
              <div
                key={pay.id}
                className="flex items-center justify-between rounded-2xl bg-[#F8F9FA] p-3.5 border border-zinc-200/50"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-zinc-900 truncate">
                    {pay.sale?.invoiceNumber || pay.saleId.slice(0, 8)}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {pay.customer?.name || "Customer"} · {pay.paymentMethod}
                  </p>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <p className="text-[13px] font-semibold text-[#0D7A47] tabular-nums">
                    +৳
                    {Number(pay.amount).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {new Date(pay.paymentDate).toLocaleDateString()}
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
                <th className="pb-3">Method</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    Loading payments...
                  </td>
                </tr>
              ) : filteredPayments.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-sm text-zinc-400"
                  >
                    No payments match your filters.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-zinc-50/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47]">
                          <CreditCard className="h-4 w-4" />
                        </span>
                        <span className="text-[13px] font-semibold text-zinc-900">
                          {pay.paymentMethod}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-700">
                      {pay.customer?.name || "—"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-600">
                      {pay.sale?.invoiceNumber || pay.saleId.slice(0, 8)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {new Date(pay.paymentDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-[#0D7A47] tabular-nums">
                      +৳
                      {Number(pay.amount).toLocaleString("en-US", {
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
