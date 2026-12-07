"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Plus, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { ApiError } from "@/lib/api";
import {
  Customer,
  customerService,
  PaymentMethod,
  SaleInvoice,
  saleService,
} from "@/services/backend";

export default function SalesPage() {
  const [sales, setSales] = useState<SaleInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [salePrice, setSalePrice] = useState("180");
  const [paidAmount, setPaidAmount] = useState("180");
  const [discount, setDiscount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");

  const fetchAll = () => {
    setLoading(true);
    Promise.all([saleService.getAll(), customerService.getAll()])
      .then(([sal, cus]) => {
        setError(null);
        setSales(Array.isArray(sal.data) ? sal.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
      })
      .catch((err) => {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load sales.",
          auth: isAuth,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    Promise.all([saleService.getAll(), customerService.getAll()])
      .then(([sal, cus]) => {
        if (!active) return;
        setError(null);
        setSales(Array.isArray(sal.data) ? sal.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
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
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await saleService.create({
        customerId,
        discount: Number(discount) || 0,
        paidAmount: Number(paidAmount) || 0,
        paymentMethod,
        items: [{ serialNumber, salePrice: Number(salePrice) }],
      });
      setSales((prev) => [res.data, ...prev]);
      setSerialNumber("");
      setShowForm(false);
      setToast(`Created invoice ${res.data.invoiceNumber}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to create sale");
    }
  };

  return (
    <AppShell
      title="Sales"
      titleMuted="Invoices"
      subtitle="Outbound serialized sales & customer billing (/api/v1/sales)"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Sale Invoice</span>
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

      {toast && (
        <div className="flex items-center justify-between rounded-2xl bg-[#E7F4ED] px-4 py-2.5 text-[13px] font-medium text-[#0D7A47]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="gsap-bento-card bento-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Customer
            </label>
            <select
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            >
              <option value="">Select customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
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
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Sale Price
            </label>
            <input
              type="number"
              required
              min={1}
              step="0.01"
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Discount / Paid
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                title="Discount"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-2.5 py-2 text-sm outline-none focus:border-[#0D7A47]"
              />
              <input
                type="number"
                min={0}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                title="Paid Amount"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-2.5 py-2 text-sm outline-none focus:border-[#0D7A47]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            >
              <option value="CASH">CASH</option>
              <option value="BKASH">BKASH</option>
              <option value="NAGAD">NAGAD</option>
              <option value="BANK">BANK</option>
              <option value="CARD">CARD</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-full bg-[#0D7A47] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            Create Sale
          </button>
        </form>
      )}

      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full min-w-[600px] text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-zinc-400">
                <th className="pb-3">Invoice</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3">Date</th>
                <th className="pb-3">Paid / Due</th>
                <th className="pb-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-zinc-400">
                    {loading ? "Loading sales..." : "No sales invoices found."}
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr key={s.id} className="hover:bg-zinc-50/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                        <span className="text-[13px] font-semibold text-zinc-900">
                          {s.invoiceNumber}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-600">
                      {s.customer?.name || s.customerId}
                    </td>
                    <td className="py-3 pr-4 text-xs text-zinc-500">
                      {new Date(s.saleDate).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-xs tabular-nums">
                      <span className="text-[#0D7A47] font-semibold">
                        ${Number(s.paidAmount).toFixed(2)}
                      </span>{" "}
                      /{" "}
                      <span className="text-amber-600">
                        ${Number(s.dueAmount).toFixed(2)} due
                      </span>
                    </td>
                    <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                      ${Number(s.totalAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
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
