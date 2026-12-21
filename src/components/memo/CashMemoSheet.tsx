"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ReceiptText,
  Search,
  Sparkles,
  X,
} from "lucide-react";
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
  onSubmit: (payload: MemoSubmitPayload) => Promise<void> | void;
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

function getProductFamilyPrefix(name: string): string {
  const trimmed = name.trim();
  const alphaMatch = trimmed.match(/^([A-Za-z]+)/);
  if (alphaMatch) return alphaMatch[1].toUpperCase();
  const numMatch = trimmed.match(/^(\d+)/);
  if (numMatch) return numMatch[1];
  return trimmed.toUpperCase();
}

function compareProductsNaturally(a: Product, b: Product): number {
  const familyA = getProductFamilyPrefix(a.name);
  const familyB = getProductFamilyPrefix(b.name);
  const familyCmp = familyA.localeCompare(familyB, undefined, {
    numeric: true,
    sensitivity: "base",
  });
  if (familyCmp !== 0) return familyCmp;

  return a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });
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
  onSubmit,
}: CashMemoSheetProps) {
  const isSale = mode === "sale";
  const prefix = isSale ? "INV" : "PUR";

  const [invoiceNumber, setInvoiceNumber] = useState(() =>
    generateInvoiceRef(prefix)
  );
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [partyName, setPartyName] = useState("");
  const [partyPhone, setPartyPhone] = useState("");
  const [partyAddress, setPartyAddress] = useState("");
  const [matchedPartyId, setMatchedPartyId] = useState<string | undefined>(
    undefined
  );
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [rows, setRows] = useState<Record<string, MemoRowDraft>>({});
  const [productSearch, setProductSearch] = useState("");
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [validationError, setValidationError] = useState<string | null>(null);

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
        `Please enter the ${isSale ? "Customer" : "Supplier"} Name (নাম).`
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

    await onSubmit({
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
  };

  const renderColumnTable = (columnProducts: Product[], startSl: number) => (
    <div className="rounded-[18px] bg-white border border-zinc-200/80 shadow-[0_2px_10px_rgba(16,24,40,0.03)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F7F8FA] border-b border-zinc-200/80 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">
              <th className="py-2.5 pl-3 pr-1.5 w-10 text-center">SL</th>
              <th className="py-2.5 px-2">PRODUCT</th>
              <th className="py-2.5 px-1.5 w-20 text-right">QTY</th>
              <th className="py-2.5 px-1.5 w-24 text-right">RATE</th>
              <th className="py-2.5 pl-1.5 pr-3 w-24 text-right">TOTAL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-xs">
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
                      ? "bg-emerald-50/70"
                      : isOutOfStock
                        ? "bg-zinc-50/60 opacity-65"
                        : "even:bg-slate-50/40 hover:bg-zinc-50/80"
                  }`}
                >
                  <td className="py-2 pl-3 pr-1.5 text-center font-medium text-zinc-400 tabular-nums">
                    {sl}
                  </td>
                  <td className="py-2 px-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-zinc-900 leading-tight">
                        {product.name}
                      </span>
                      <span className="inline-flex items-center rounded-md bg-zinc-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-zinc-600">
                        {unit}
                      </span>
                    </div>
                    {isSale && (
                      <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                        Avg: ৳{formatBdt(avgCost)} ·{" "}
                        <span
                          className={
                            availStock > 0
                              ? "text-[#0D7A47] font-medium"
                              : "text-rose-500 font-medium"
                          }
                        >
                          Stock: {availStock} {unit}
                        </span>
                      </p>
                    )}
                  </td>
                  <td className="py-1.5 px-1.5">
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
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-right text-xs font-medium text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:border-[#0D7A47] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:bg-zinc-100 disabled:cursor-not-allowed"
                    />
                  </td>
                  <td className="py-1.5 px-1.5">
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
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-right text-xs font-medium text-zinc-900 tabular-nums placeholder:text-zinc-300 focus:border-[#0D7A47] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none disabled:bg-zinc-100 disabled:cursor-not-allowed"
                    />
                  </td>
                  <td className="py-2 pl-1.5 pr-3 text-right tabular-nums">
                    {lineTotal > 0 ? (
                      <span className="font-bold text-[#0D7A47]">
                        ৳{formatBdt(lineTotal)}
                      </span>
                    ) : (
                      <span className="text-zinc-300">—</span>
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

      {/* Cash Memo Header Card */}
      <section className="rounded-[22px] bg-white border border-zinc-200/80 p-4 sm:p-5 shadow-[0_4px_16px_rgba(16,24,40,0.04)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-zinc-100">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E8F5EE] text-[#0D7A47]">
              <ReceiptText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-900">
                AKE Enterprise
              </h2>
              <p className="text-xs font-medium text-[#0D7A47]">
                {isSale ? "Sales Cash Memo" : "Purchase Cash Memo"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label className="block text-[10.5px] font-medium text-zinc-500 mb-1">
                Invoice #
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder={`${prefix}-20261221-XXXX`}
                  className="w-40 sm:w-44 rounded-xl border border-zinc-200 bg-[#F7F8FA] px-3 py-1.5 text-xs font-semibold text-zinc-800 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setInvoiceNumber(generateInvoiceRef(prefix))}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  title="Auto-generate Invoice #"
                >
                  <Sparkles className="h-3 w-3 text-[#0D7A47]" />
                  <span>Auto</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-medium text-zinc-500 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-xl border border-zinc-200 bg-[#F7F8FA] px-3 py-1.5 text-xs font-medium text-zinc-800 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Direct Party Inputs (Name, Mobile, Address) */}
        <div ref={suggestionBoxRef} className="relative">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-zinc-600 mb-1">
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
                className="w-full rounded-xl border border-zinc-200 bg-[#F7F8FA] px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-zinc-600 mb-1">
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
                className="w-full rounded-xl border border-zinc-200 bg-[#F7F8FA] px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-zinc-600 mb-1">
                Address
              </span>
              <input
                type="text"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
                placeholder="Optional address..."
                className="w-full rounded-xl border border-zinc-200 bg-[#F7F8FA] px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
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
      <div className="sticky bottom-3 z-20 rounded-[22px] border border-zinc-200/90 bg-white/95 backdrop-blur-md px-4 py-3.5 shadow-[0_12px_32px_rgba(16,24,40,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Totals */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div>
              <span className="block text-[10.5px] font-medium text-zinc-500">
                Selected Items
              </span>
              <span className="text-sm font-bold text-zinc-900 tabular-nums">
                {filledItems.length}{" "}
                {filledItems.length === 1 ? "item" : "items"}
              </span>
            </div>

            <div>
              <span className="block text-[10.5px] font-medium text-zinc-500">
                Total Amount
              </span>
              <span className="text-base sm:text-lg font-bold text-zinc-900 tabular-nums">
                ৳{formatBdt(totalAmount)}
              </span>
            </div>

            <div>
              <span className="block text-[10.5px] font-medium text-zinc-500">
                Due Amount
              </span>
              <span
                className={`text-base sm:text-lg font-bold tabular-nums ${
                  dueAmount > 0 ? "text-amber-600" : "text-[#0D7A47]"
                }`}
              >
                ৳{formatBdt(dueAmount)}
              </span>
            </div>
          </div>

          {/* Payment Inputs + Submit */}
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="block">
              <span className="block text-[10.5px] font-medium text-zinc-500 mb-1">
                Paid / Advance
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                max={totalAmount > 0 ? totalAmount : undefined}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-28 sm:w-32 rounded-xl border border-zinc-200 bg-[#F7F8FA] px-3 py-1.5 text-xs font-semibold text-zinc-900 tabular-nums focus:border-[#0D7A47] focus:bg-white focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-[10.5px] font-medium text-zinc-500 mb-1">
                Method
              </span>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="rounded-xl border border-zinc-200 bg-[#F7F8FA] px-2.5 py-1.5 text-xs font-semibold text-zinc-800 focus:border-[#0D7A47] focus:bg-white focus:outline-none"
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
              className="inline-flex items-center gap-2 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(13,122,71,0.25)] hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? "Saving..."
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
