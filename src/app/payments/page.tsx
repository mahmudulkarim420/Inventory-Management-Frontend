"use client";

import { useEffect, useState } from "react";
import { CreditCard, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  PaymentMethod,
  PaymentRecord,
  paymentService,
  SaleInvoice,
  saleService,
} from "@/services/backend";

export default function PaymentsPage() {
  const toast = useToast();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [sales, setSales] = useState<SaleInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [saleId, setSaleId] = useState("");
  const [amount, setAmount] = useState("100");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [notes, setNotes] = useState("");

  const fetchAll = () => {
    setLoading(true);
    Promise.all([paymentService.getAll(), saleService.getAll()])
      .then(([pay, sal]) => {
        setError(null);
        setPayments(Array.isArray(pay.data) ? pay.data : []);
        setSales(Array.isArray(sal.data) ? sal.data : []);
      })
      .catch((err) => {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load payments.",
          auth: isAuth,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    Promise.all([paymentService.getAll(), saleService.getAll()])
      .then(([pay, sal]) => {
        if (!active) return;
        setError(null);
        setPayments(Array.isArray(pay.data) ? pay.data : []);
        setSales(Array.isArray(sal.data) ? sal.data : []);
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
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await paymentService.create({
        saleId,
        amount: Number(amount),
        paymentMethod,
        notes: notes || undefined,
      });
      setPayments((prev) => [res.data, ...prev]);
      setNotes("");
      setShowForm(false);
      toast.success("Customer payment recorded successfully.");
      fetchAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record payment.");
    }
  };

  return (
    <AppShell
      title="Payments"
      titleMuted="Ledger"
      subtitle="Customer invoice collections & due settlements (/api/v1/payments)"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Record Payment</span>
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
        title="Record Customer Payment"
        subtitle="Settle due balance on an existing sale invoice"
        icon={<CreditCard className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Sale Invoice
            </label>
            <select
              required
              value={saleId}
              onChange={(e) => setSaleId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            >
              <option value="">Select invoice</option>
              {sales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.invoiceNumber} (Due: ${Number(s.dueAmount)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Amount
              </label>
              <input
                type="number"
                required
                min={1}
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
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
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
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              Save Payment
            </button>
          </div>
        </form>
      </AnimatedModal>

      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[540px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Method</th>
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Date</th>
                <th className="pb-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-sm text-zinc-400">
                    {loading ? "Loading payments..." : "No payments recorded yet."}
                  </td>
                </tr>
              ) : (
                payments.map((pay) => (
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
                    <td className="py-3 pr-4 text-xs text-zinc-600">
                      {pay.sale?.invoiceNumber || pay.saleId.slice(0, 8)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {new Date(pay.paymentDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-[#0D7A47] tabular-nums">
                      +${Number(pay.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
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
