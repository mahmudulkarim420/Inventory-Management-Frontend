"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  Customer,
  customerService,
  PaymentMethod,
  PaymentRecord,
  paymentService,
  Product,
  ProductCondition,
  productService,
  PurchaseOrder,
  purchaseService,
  SaleInvoice,
  saleService,
  Supplier,
  supplierService,
} from "@/services/backend";

export default function OrdersPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"purchases" | "sales" | "payments">(
    "purchases"
  );
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [sales, setSales] = useState<SaleInvoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );
  const [showForm, setShowForm] = useState(false);

  // Purchase form state
  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [purchaseQty, setPurchaseQty] = useState("1");
  const [condition, setCondition] = useState<ProductCondition>("NEW");
  const [purchasePrice, setPurchasePrice] = useState("100");

  // Sale form state
  const [customerId, setCustomerId] = useState("");
  const [saleItemId, setSaleItemId] = useState("");
  const [saleQty, setSaleQty] = useState("1");
  const [salePrice, setSalePrice] = useState("150");
  const [paidAmount, setPaidAmount] = useState("150");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");

  // Payment form state
  const [paymentSaleId, setPaymentSaleId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("50");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pur, sal, pay, sup, cus, prod] = await Promise.all([
        purchaseService.getAll(),
        saleService.getAll(),
        paymentService.getAll(),
        supplierService.getAll(),
        customerService.getAll(),
        productService.getAll(),
      ]);
      setPurchases(Array.isArray(pur.data) ? pur.data : []);
      setSales(Array.isArray(sal.data) ? sal.data : []);
      setPayments(Array.isArray(pay.data) ? pay.data : []);
      setSuppliers(Array.isArray(sup.data) ? sup.data : []);
      setCustomers(Array.isArray(cus.data) ? cus.data : []);
      setProducts(Array.isArray(prod.data) ? prod.data : []);
    } catch (err) {
      const isAuth = err instanceof ApiError && err.status === 401;
      setError({
        msg:
          err instanceof Error ? err.message : "Unable to load orders data.",
        auth: isAuth,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      purchaseService.getAll(),
      saleService.getAll(),
      paymentService.getAll(),
      supplierService.getAll(),
      customerService.getAll(),
      productService.getAll(),
    ])
      .then(([pur, sal, pay, sup, cus, prod]) => {
        if (!active) return;
        setError(null);
        setPurchases(Array.isArray(pur.data) ? pur.data : []);
        setSales(Array.isArray(sal.data) ? sal.data : []);
        setPayments(Array.isArray(pay.data) ? pay.data : []);
        setSuppliers(Array.isArray(sup.data) ? sup.data : []);
        setCustomers(Array.isArray(cus.data) ? cus.data : []);
        setProducts(Array.isArray(prod.data) ? prod.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg:
            err instanceof Error ? err.message : "Unable to load orders data.",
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

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await purchaseService.create({
        supplierId,
        items: [
          {
            productId,
            quantity: Math.max(1, Math.floor(Number(purchaseQty) || 1)),
            condition,
            purchasePrice: Number(purchasePrice),
          },
        ],
      });
      setPurchases((prev) => [res.data, ...prev]);
      setPurchaseQty("1");
      setShowForm(false);
      toast.success("Purchase recorded & stock added.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create purchase.");
    }
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await saleService.create({
        customerId,
        discount: 0,
        paidAmount: Number(paidAmount),
        paymentMethod,
        items: [
          {
            inventoryItemId: saleItemId,
            quantity: Math.max(1, Math.floor(Number(saleQty) || 1)),
            salePrice: Number(salePrice),
          },
        ],
      });
      setSales((prev) => [res.data, ...prev]);
      setSaleItemId("");
      setSaleQty("1");
      setShowForm(false);
      toast.success(`Sale invoice ${res.data.invoiceNumber} created.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create sale.");
    }
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await paymentService.create({
        saleId: paymentSaleId,
        amount: Number(paymentAmount),
        paymentMethod,
      });
      if (res.data?.payment) {
        setPayments((prev) => [res.data.payment, ...prev]);
      }
      setShowForm(false);
      toast.success("Customer payment recorded successfully.");
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record payment.");
    }
  };

  return (
    <AppShell
      title="Orders"
      titleMuted="& Payments"
      subtitle="Inbound purchases (/purchases), sales invoices (/sales), and due payments (/payments)"
      actions={
        <>
          <div className="flex rounded-full bg-white p-1 border border-zinc-200/80">
            {(["purchases", "sales", "payments"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  setShowForm(false);
                }}
                className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium capitalize cursor-pointer transition-colors ${
                  tab === t
                    ? "bg-[#0D7A47] text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {tab === "purchases"
                ? "New Purchase"
                : tab === "sales"
                  ? "New Sale"
                  : "Record Payment"}
            </span>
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
        open={showForm && tab === "purchases"}
        onClose={() => setShowForm(false)}
        title="New Purchase Order"
        subtitle="Record inbound serialized stock from a supplier"
        icon={<ArrowDownLeft className="h-4 w-4" />}
      >
        <form onSubmit={handleCreatePurchase} className="space-y-3.5">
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
                Quantity
              </label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={purchaseQty}
                onChange={(e) => setPurchaseQty(e.target.value)}
                placeholder="1"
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
                Unit Cost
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

      <AnimatedModal
        open={showForm && tab === "sales"}
        onClose={() => setShowForm(false)}
        title="New Sale Invoice"
        subtitle="Bill a serialized unit to a customer"
        icon={<ArrowUpRight className="h-4 w-4" />}
      >
        <form onSubmit={handleCreateSale} className="space-y-3.5">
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
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Inventory Item ID
              </label>
              <input
                type="text"
                required
                value={saleItemId}
                onChange={(e) => setSaleItemId(e.target.value)}
                placeholder="Item ID"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Paid Amount
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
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
              Create Invoice
            </button>
          </div>
        </form>
      </AnimatedModal>

      <AnimatedModal
        open={showForm && tab === "payments"}
        onClose={() => setShowForm(false)}
        title="Record Customer Payment"
        subtitle="Settle due balance on a sale invoice"
        icon={<CreditCard className="h-4 w-4" />}
      >
        <form onSubmit={handleCreatePayment} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Sale Invoice
            </label>
            <select
              required
              value={paymentSaleId}
              onChange={(e) => setPaymentSaleId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            >
              <option value="">Select invoice</option>
              {sales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.invoiceNumber} (Due: ৳{Number(s.dueAmount)})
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
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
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
              Record Payment
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* List Card */}
      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="overflow-x-auto thin-scrollbar">
          {tab === "purchases" && (
            <table className="w-full min-w-[560px] text-left border-collapse">
              <thead>
                <tr className="text-[11.5px] font-medium text-zinc-400">
                  <th className="pb-3">Purchase</th>
                  <th className="pb-3">Supplier</th>
                  <th className="pb-3">Date</th>
                  <th className="pb-3 text-right">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-zinc-400">
                      {loading ? "Loading purchases..." : "No purchases recorded yet."}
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
                        ৳{Number(p.totalAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "sales" && (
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
                      {loading ? "Loading sales..." : "No sales invoices yet."}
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
                          ৳{Number(s.paidAmount).toFixed(2)}
                        </span>{" "}
                        /{" "}
                        <span className="text-amber-600">
                          ৳{Number(s.dueAmount).toFixed(2)} due
                        </span>
                      </td>
                      <td className="py-3 text-right text-[13px] font-semibold text-zinc-900 tabular-nums">
                        ৳{Number(s.totalAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === "payments" && (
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
                        +৳{Number(pay.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}
