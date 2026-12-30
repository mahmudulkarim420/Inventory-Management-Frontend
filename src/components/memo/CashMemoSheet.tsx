"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Phone,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { compareProductsNaturally } from "@/lib/productSort";
import { PaymentMethod, Product } from "@/services/backend";

export interface MemoPartyOption {
  id: string;
  name: string;
  phone: string;
  address?: string | null;
}

export interface MemoRowDraft {
  qty: string;
  rate: string;
}

export interface MemoFilledItem {
  product: Product;
  quantity: number;
  rate: number;
  lineTotal: number;
}

export interface MemoSubmitPayload {
  invoiceNumber: string;
  date: string;
  party: {
    matchedId?: string;
    name: string;
    phone: string;
    address: string;
  };
  items: MemoFilledItem[];
  totalAmount: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
}

export interface MemoInitialValues {
  invoiceNumber?: string;
  date?: string;
  party?: {
    matchedId?: string;
    name: string;
    phone: string;
    address?: string;
  };
  rows?: Record<string, MemoRowDraft>;
  paidAmount?: string;
  paymentMethod?: PaymentMethod;
}

interface CashMemoSheetProps {
  mode: "purchase" | "sale";
  backHref: string;
  backLabel: string;
  products: Product[];
  parties: MemoPartyOption[];
  stockByProductId?: Record<string, number>;
  avgCostByProductId?: Record<string, number>;
  loading?: boolean;
  submitting?: boolean;
  isEditMode?: boolean;
  initialValues?: MemoInitialValues | null;
  onSubmit: (payload: MemoSubmitPayload) => Promise<boolean | void> | boolean | void;
}

function generateInvoiceRef(prefix: "PUR" | "INV"): string {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${today}-${suffix}`;
}

function formatBdt(amount: number): string {
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function CashMemoSheet({
  mode,
  backHref,
  backLabel,
  products,
  parties,
  stockByProductId,
  avgCostByProductId,
  loading = false,
  submitting = false,
  isEditMode = false,
  initialValues = null,
  onSubmit,
}: CashMemoSheetProps) {
  const isSale = mode === "sale";
  const prefix = isSale ? "INV" : "PUR";

  const [invoiceNumber, setInvoiceNumber] = useState(
    () => initialValues?.invoiceNumber || generateInvoiceRef(prefix)
  );
  const [date, setDate] = useState(
    () => initialValues?.date || new Date().toISOString().slice(0, 10)
  );

  const [partyName, setPartyName] = useState(
    () => initialValues?.party?.name || ""
  );
  const [partyPhone, setPartyPhone] = useState(
    () => initialValues?.party?.phone || ""
  );
  const [partyAddress, setPartyAddress] = useState(
    () => initialValues?.party?.address || ""
  );
  const [matchedPartyId, setMatchedPartyId] = useState<string | undefined>(
    () => initialValues?.party?.matchedId
  );
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [rows, setRows] = useState<Record<string, MemoRowDraft>>(
    () => initialValues?.rows || {}
  );
  const [productSearch, setProductSearch] = useState("");
  const [paidAmount, setPaidAmount] = useState(
    () => initialValues?.paidAmount ?? "0"
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    () => initialValues?.paymentMethod || "CASH"
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const resetMemoForm = useCallback(() => {
    setPartyName("");
    setPartyPhone("");
    setPartyAddress("");
    setMatchedPartyId(undefined);
    setShowSuggestions(false);
    setInvoiceNumber(generateInvoiceRef(prefix));
    setDate(new Date().toISOString().slice(0, 10));
    setProductSearch("");
    setRows({});
    setPaidAmount("0");
    setPaymentMethod("CASH");
    setValidationError(null);
  }, [prefix]);

  const suggestionBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionBoxRef.current &&
        !suggestionBoxRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const suggestions = useMemo(() => {
    const nameQ = partyName.trim().toLowerCase();
    const phoneQ = normalizeDigits(partyPhone);
    if (!nameQ && !phoneQ) return [];

    return parties
      .filter((p) => {
        const matchName = nameQ && p.name.toLowerCase().includes(nameQ);
        const matchPhone =
          phoneQ && normalizeDigits(p.phone).includes(phoneQ);
        return Boolean(matchName || matchPhone);
      })
      .slice(0, 6);
  }, [parties, partyName, partyPhone]);

  const handleSelectSuggestion = (party: MemoPartyOption) => {
    setMatchedPartyId(party.id);
    setPartyName(party.name);
    setPartyPhone(party.phone);
    setPartyAddress(party.address || "");
    setShowSuggestions(false);
  };

  const updateRow = (
    productId: string,
    field: keyof MemoRowDraft,
    value: string
  ) => {
    setValidationError(null);
    setRows((prev) => {
      const current = prev[productId] || { qty: "", rate: "" };
      return {
        ...prev,
        [productId]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const { filledItems, totalAmount } = useMemo(() => {
    const items: MemoFilledItem[] = [];
    let total = 0;

    for (const product of products) {
      const draft = rows[product.id];
      if (!draft) continue;
      const qty = Number(draft.qty);
      const rate = Number(draft.rate);
      if (
        Number.isFinite(qty) &&
        qty > 0 &&
        Number.isFinite(rate) &&
        rate > 0
      ) {
        const lineTotal = qty * rate;
        total += lineTotal;
        items.push({ product, quantity: qty, rate, lineTotal });
      }
    }

    return { filledItems: items, totalAmount: total };
  }, [products, rows]);

  const numericPaid = Math.max(0, Number(paidAmount) || 0);
  const dueAmount = Math.max(0, totalAmount - numericPaid);

  const sortedProducts = useMemo(
    () => [...products].sort(compareProductsNaturally),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return sortedProducts;
    return sortedProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
  }, [sortedProducts, productSearch]);

  const midIndex = Math.ceil(filteredProducts.length / 2);
  const leftProducts = useMemo(
    () => filteredProducts.slice(0, midIndex),
    [filteredProducts, midIndex]
  );
  const rightProducts = useMemo(
    () => filteredProducts.slice(midIndex),
    [filteredProducts, midIndex]
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setValidationError(null);

    if (!partyName.trim()) {
      setValidationError(
        `Please enter the ${isSale ? "Customer" : "Supplier"} Name.`
      );
      return;
    }

    if (filledItems.length === 0) {
      setValidationError(
        "Fill in Qty and Rate for at least one product in the ledger."
      );
      return;
    }

    for (const item of filledItems) {
      const unit = item.product.unit || "PCS";
      if (unit === "PCS") {
        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
          setValidationError(
            `Quantity for "${item.product.name}" must be a whole number (PCS).`
          );
          return;
        }
      } else if (item.quantity < 0.001) {
        setValidationError(
          `Quantity for "${item.product.name}" must be at least 0.001 KG.`
        );
        return;
      }

      if (isSale && stockByProductId) {
        const avail = stockByProductId[item.product.id] ?? 0;
        if (item.quantity > avail) {
          setValidationError(
            `Requested ${item.quantity} ${unit} of "${item.product.name}" exceeds available stock (${avail} ${unit}).`
          );
          return;
        }
      }
    }

    if (numericPaid > totalAmount) {
      setValidationError("Paid / Advance amount cannot exceed Total Amount.");
      return;
    }

    const result = await onSubmit({
      invoiceNumber: invoiceNumber.trim() || generateInvoiceRef(prefix),
      date,
      party: {
        matchedId: matchedPartyId,
        name: partyName.trim(),
        phone: partyPhone.trim(),
        address: partyAddress.trim(),
      },
      items: filledItems,
      totalAmount,
      paidAmount: numericPaid,
      paymentMethod,
    });
    if (result !== false && !isEditMode) {
      resetMemoForm();
    }
  };

  const renderColumnTable = (columnProducts: Product[], startSl: number) => (
    <div className="rounded-[18px] bg-white border border-slate-200 shadow-[0_3px_14px_rgba(16,24,40,0.05)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className={`text-[10.5px] font-bold uppercase tracking-wider text-white ${
                isSale ? "bg-indigo-700" : "bg-emerald-700"
              }`}
            >
              <th className="py-2.5 pl-3 pr-1.5 w-10 text-center border-r border-white/15">
                SL
              </th>
              <th className="py-2.5 px-2.5 border-r border-white/15">
                PRODUCT
              </th>
              <th className="py-2.5 px-1.5 w-20 text-right border-r border-white/15">
                QTY
              </th>
              <th className="py-2.5 px-1.5 w-24 text-right border-r border-white/15">
                RATE
              </th>
              <th className="py-2.5 pl-1.5 pr-3 w-24 text-right">TOTAL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {columnProducts.map((product, idx) => {
              const sl = startSl + idx;
              const unit = product.unit || "PCS";
              const draft = rows[product.id] || { qty: "", rate: "" };
              const qtyNum = Number(draft.qty);
              const rateNum = Number(draft.rate);
              const hasQty = Number.isFinite(qtyNum) && qtyNum > 0;
              const hasRate = Number.isFinite(rateNum) && rateNum > 0;
              const lineTotal = hasQty && hasRate ? qtyNum * rateNum : 0;

              const availStock = stockByProductId?.[product.id] ?? 0;
              const avgCost = avgCostByProductId?.[product.id] ?? 0;
              const isOutOfStock = isSale && availStock <= 0;

              return (
                <tr
                  key={product.id}
                  className={`transition-colors ${
                    hasQty
                      ? "bg-emerald-100/70"
                      : isOutOfStock
                        ? "bg-slate-50/70 opacity-60"
                        : isSale
                          ? "even:bg-indigo-50/30 hover:bg-indigo-50/60"
                          : "even:bg-emerald-50/35 hover:bg-emerald-50/70"
                  }`}
                >
                  <td className="py-2 pl-3 pr-1.5 text-center font-semibold text-slate-400 tabular-nums border-r border-slate-200/80">
                    {sl}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-200/80">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`leading-tight ${
                          hasQty
                            ? "font-semibold text-zinc-950"
                            : "font-medium text-zinc-900"
                        }`}
                      >
                        {product.name}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${
                          unit === "KG"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        }`}
                      >
                        {unit}
                      </span>
                    </div>
                    {isSale && (
                      <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                        Avg: ৳{formatBdt(avgCost)} ·{" "}
                        <span
                          className={
                            availStock > 0
                              ? "text-emerald-700 font-medium"
                              : "text-rose-500 font-medium"
                          }
                        >
                          Stock: {availStock} {unit}
                        </span>
                      </p>
                    )}
                  </td>
                  <td className="py-1.5 px-1.5 border-r border-slate-200/80">
                    <input
                      type="number"
                      step={unit === "KG" ? "0.001" : "1"}
                      min="0"
                      max={isSale && availStock > 0 ? availStock : undefined}
                      disabled={isOutOfStock}
                      value={draft.qty}
                      onChange={(e) =>
                        updateRow(product.id, "qty", e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.preventDefault();
                      }}
                      placeholder="0"
                      aria-label={`${product.name} quantity`}
                      className={`w-full rounded-lg border border-slate-300/90 bg-white px-2 py-1 text-right text-xs font-semibold text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:outline-none disabled:bg-zinc-100 disabled:cursor-not-allowed ${
                        isSale
                          ? "focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/25"
                          : "focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/25"
                      }`}
                    />
                  </td>
                  <td className="py-1.5 px-1.5 border-r border-slate-200/80">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={isOutOfStock}
                      value={draft.rate}
                      onChange={(e) =>
                        updateRow(product.id, "rate", e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.preventDefault();
                      }}
                      placeholder="0.00"
                      aria-label={`${product.name} rate`}
                      className={`w-full rounded-lg border border-slate-300/90 bg-white px-2 py-1 text-right text-xs font-semibold text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:outline-none disabled:bg-zinc-100 disabled:cursor-not-allowed ${
                        isSale
                          ? "focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/25"
                          : "focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/25"
                      }`}
                    />
                  </td>
                  <td className="py-2 pl-1.5 pr-3 text-right tabular-nums">
                    {lineTotal > 0 ? (
                      <span className="font-bold text-emerald-700">
                        ৳{formatBdt(lineTotal)}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4 pb-28">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </Link>
        <span className="text-[11.5px] text-zinc-400">
          Fill in Qty &amp; Rate only for the items you are{" "}
          {isSale ? "selling" : "buying"}
        </span>
      </div>

      {/* Branded Cash Memo Letterhead + Party Strip */}
      <section
        className={`rounded-[22px] border overflow-hidden shadow-[0_6px_22px_rgba(16,24,40,0.06)] ${
          isSale ? "border-indigo-200/90" : "border-emerald-200/90"
        } bg-white`}
      >
        {/* Top Branded Letterhead Banner */}
        <div
          className={`px-4 py-4 sm:px-6 sm:py-5 border-b ${
            isSale
              ? "bg-gradient-to-r from-indigo-50 via-blue-50/80 to-indigo-50 border-indigo-200/70"
              : "bg-gradient-to-r from-emerald-50 via-teal-50/80 to-emerald-50 border-emerald-200/70"
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="hidden lg:block" aria-hidden="true" />

            {/* Centered Brand Identity */}
            <div className="text-center space-y-1.5">
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-zinc-900">
                AKE | AL-KARIM ENTERPRISE
              </h2>
              <div>
                <span
                  className={`inline-flex items-center rounded-full px-3.5 py-0.5 text-[10.5px] font-bold uppercase tracking-widest text-white shadow-sm ${
                    isSale ? "bg-indigo-700" : "bg-emerald-700"
                  }`}
                >
                  {isSale ? "SALES CASH MEMO" : "PURCHASE CASH MEMO"}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs font-medium text-zinc-600 max-w-xl mx-auto">
                74/5, Uttar Rayerbag, Dotala Masjid Road (Gazi Humayun Kabir
                House), Jatrabari, Dhaka-1362
              </p>
              <p
                className={`text-[11px] font-semibold ${
                  isSale ? "text-indigo-700" : "text-emerald-700"
                }`}
              >
                Buy &amp; Sell of Old/Used Mobile, Circuit, Motherboard &amp;
                Parts
              </p>
            </div>

            {/* Right Proprietor Contact Card */}
            <div className="lg:justify-self-end mx-auto lg:mx-0 rounded-2xl bg-white/85 backdrop-blur-sm border border-white/90 px-3.5 py-2.5 shadow-sm text-[11px] text-zinc-700 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-zinc-800">
                  Prop: Gazi Humayun Kabir
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-zinc-900 tabular-nums">
                  <Phone
                    className={`h-3 w-3 ${
                      isSale ? "text-indigo-600" : "text-emerald-600"
                    }`}
                  />
                  01825-738118
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold text-zinc-800">
                  Prop: Habibur Rahman
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-zinc-900 tabular-nums">
                  <Phone
                    className={`h-3 w-3 ${
                      isSale ? "text-indigo-600" : "text-emerald-600"
                    }`}
                  />
                  01755-979432
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Tinted Invoice # + Date + Party Inputs Strip */}
        <div className="p-4 sm:p-5 bg-slate-50/70 space-y-3.5">
          <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-slate-200/80">
            <div className="flex flex-wrap items-center gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                  Invoice #
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder={`${prefix}-20261221-XXXX`}
                    className="w-40 sm:w-48 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 focus:border-[#0D7A47] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setInvoiceNumber(generateInvoiceRef(prefix))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-slate-50 cursor-pointer"
                    title="Auto-generate Invoice #"
                  >
                    <Sparkles
                      className={`h-3 w-3 ${
                        isSale ? "text-indigo-600" : "text-emerald-600"
                      }`}
                    />
                    <span>Auto</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 focus:border-[#0D7A47] focus:outline-none"
                />
              </div>
            </div>
          </div>

        {/* Direct Party Inputs (Name, Mobile, Address) */}
        <div ref={suggestionBoxRef} className="relative">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-[11px] font-semibold text-zinc-600 mb-1">
                {isSale ? "Customer Name" : "Supplier Name"} *
              </span>
              <input
                type="text"
                required
                value={partyName}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setPartyName(e.target.value);
                  setMatchedPartyId(undefined);
                  setShowSuggestions(true);
                }}
                placeholder={
                  isSale ? "Type customer name..." : "Type supplier name..."
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#0D7A47] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Mobile
              </span>
              <input
                type="tel"
                value={partyPhone}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setPartyPhone(e.target.value);
                  setMatchedPartyId(undefined);
                  setShowSuggestions(true);
                }}
                placeholder="01XXXXXXXXX"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#0D7A47] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Address
              </span>
              <input
                type="text"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
                placeholder="Optional address..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#0D7A47] focus:outline-none"
              />
            </label>
          </div>

          {matchedPartyId && (
            <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#0D7A47]">
              <CheckCircle2 className="h-3 w-3" />
              <span>
                Linked to existing {isSale ? "customer" : "supplier"} record
              </span>
            </p>
          )}

          {/* Subtle Optional Autocomplete Suggestions */}
          {showSuggestions && suggestions.length > 0 && !matchedPartyId && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-lg max-w-xl">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Existing {isSale ? "Customers" : "Suppliers"} (optional match)
              </p>
              {suggestions.map((party) => (
                <button
                  key={party.id}
                  type="button"
                  onClick={() => handleSelectSuggestion(party)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-emerald-50/80 cursor-pointer"
                >
                  <div>
                    <span className="font-semibold text-zinc-900">
                      {party.name}
                    </span>
                    {party.address && (
                      <span className="ml-2 text-[11px] text-zinc-400">
                        {party.address}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-[#0D7A47] tabular-nums">
                    {party.phone}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        </div>
      </section>

      {validationError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {validationError}
        </div>
      )}

      {/* Live Search Bar Above 2-Column Product Grid */}
      {!loading && products.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Search products..."
              aria-label="Search products"
              className="w-full rounded-full border border-zinc-200/90 bg-white pl-9 pr-8 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 shadow-[0_2px_8px_rgba(16,24,40,0.03)] focus:border-[#0D7A47] focus:ring-2 focus:ring-emerald-500/15 focus:outline-none"
            />
            {productSearch && (
              <button
                type="button"
                onClick={() => setProductSearch("")}
                aria-label="Clear product search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <span className="text-[11.5px] text-zinc-500 tabular-nums">
            Showing {filteredProducts.length} of {products.length} products
          </span>
        </div>
      )}

      {/* 2-Column Pre-Populated Product Chart */}
      {loading ? (
        <div className="rounded-[20px] bg-white border border-zinc-200/80 p-10 text-center text-xs text-zinc-500">
          <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-[#0D7A47]" />
          Loading product catalog...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-[20px] bg-white border border-zinc-200/80 p-10 text-center text-xs text-zinc-500">
          No products found in catalog. Add products first on the Products page.
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-[20px] bg-white border border-zinc-200/80 p-10 text-center text-xs text-zinc-500">
          No products match &ldquo;{productSearch}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {renderColumnTable(leftProducts, 1)}
          {rightProducts.length > 0 &&
            renderColumnTable(rightProducts, midIndex + 1)}
        </div>
      )}

      {/* Sticky Bottom Summary & Payment Footer */}
      <div className="sticky bottom-3 z-20 rounded-[22px] border border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3.5 shadow-[0_14px_36px_rgba(16,24,40,0.14)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Totals */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold tabular-nums ${
                filledItems.length > 0
                  ? isSale
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              <span>Selected Items:</span>
              <span>{filledItems.length}</span>
            </div>

            <div
              className={`rounded-2xl border px-3.5 py-1.5 ${
                isSale
                  ? "bg-indigo-50 border-indigo-200 text-indigo-950"
                  : "bg-emerald-50 border-emerald-200 text-emerald-950"
              }`}
            >
              <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Total Amount
              </span>
              <span className="text-base sm:text-lg font-extrabold tabular-nums">
                ৳{formatBdt(totalAmount)}
              </span>
            </div>

            <div
              className={`rounded-2xl border px-3.5 py-1.5 ${
                dueAmount > 0
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-75">
                Due Amount
              </span>
              <span className="text-base sm:text-lg font-extrabold tabular-nums">
                ৳{formatBdt(dueAmount)}
              </span>
            </div>
          </div>

          {/* Payment Inputs + Submit */}
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="block">
              <span className="block text-[10.5px] font-semibold text-zinc-500 mb-1">
                Paid / Advance
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                max={totalAmount > 0 ? totalAmount : undefined}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-28 sm:w-32 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-zinc-900 tabular-nums focus:border-[#0D7A47] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[10.5px] font-semibold text-zinc-500 mb-1">
                Method
              </span>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-zinc-800 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
              >
                <option value="CASH">CASH</option>
                <option value="BKASH">BKASH</option>
                <option value="NAGAD">NAGAD</option>
                <option value="BANK">BANK</option>
              </select>
            </label>

            <button
              type="submit"
              disabled={submitting || filledItems.length === 0}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer shadow-md transition-colors ${
                isSale
                  ? "bg-indigo-700 hover:bg-indigo-800 shadow-indigo-700/25"
                  : "bg-emerald-700 hover:bg-emerald-800 shadow-emerald-700/25"
              }`}
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? isEditMode
                    ? "Updating..."
                    : "Saving..."
                  : isEditMode
                    ? isSale
                      ? "Update Sale Memo"
                      : "Update Purchase Memo"
                    : isSale
                      ? "Save Sale Memo"
                      : "Save Purchase Memo"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
