"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, Sparkles, Truck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  DraftPurchaseItem,
  EMPTY_PURCHASE_ITEM,
  getDraftPurchaseTotal,
  getDraftPurchaseUnitCount,
  PurchaseItemList,
  validateDraftPurchaseItems,
} from "@/components/purchases/PurchaseItemList";
import { PurchasePaymentSection } from "@/components/purchases/PurchasePaymentSection";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { FormCardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError, getActionErrorMessage } from "@/lib/api";
import {
  PaymentMethod,
  Product,
  productService,
  purchaseService,
  Supplier,
  supplierService,
} from "@/services/backend";

export default function NewPurchasePage() {
  const router = useRouter();
  const toast = useToast();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>([
    { ...EMPTY_PURCHASE_ITEM },
  ]);

  useEffect(() => {
    let active = true;
    Promise.all([
      supplierService.getAll({ limit: 100 }),
      productService.getAll({ limit: 100 }),
    ])
      .then(([supRes, prodRes]) => {
        if (!active) return;
        const supList = Array.isArray(supRes.data) ? supRes.data : [];
        const prodList = Array.isArray(prodRes.data) ? prodRes.data : [];
        setSuppliers(supList);
        setProducts(prodList);
        if (supList[0]) setSupplierId(supList[0].id);
        if (prodList[0]) {
          setDraftItems([{ ...EMPTY_PURCHASE_ITEM, productId: prodList[0].id }]);
        }
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Failed to load suppliers and products.",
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

  const updateDraftItem = (
    idx: number,
    patch: Partial<DraftPurchaseItem>
  ) => {
    setDraftItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleDuplicateRow = (idx: number) => {
    const source = draftItems[idx];
    if (!source) return;
    const cloned: DraftPurchaseItem = {
      productId: source.productId,
      quantity: source.quantity,
      purchasePrice: source.purchasePrice,
    };
    setDraftItems((prev) => [
      ...prev.slice(0, idx + 1),
      cloned,
      ...prev.slice(idx + 1),
    ]);
  };

  const draftTotal = useMemo(
    () => getDraftPurchaseTotal(draftItems),
    [draftItems]
  );

  const draftUnitCount = useMemo(
    () => getDraftPurchaseUnitCount(draftItems),
    [draftItems]
  );

  const handleAutoInvoiceNumber = () => {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let suffix = "";
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setInvoiceNumber(`PUR-${today}-${suffix}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    if (!supplierId) {
      toast.error("Select a supplier first.");
      return;
    }

    const validation = validateDraftPurchaseItems(draftItems, products);
    if (!validation.valid) {
      toast.error(validation.error || "Please check purchase items.");
      return;
    }

    const numericPaid = Math.max(0, Number(paidAmount) || 0);
    if (numericPaid > draftTotal) {
      toast.error("Paid amount cannot exceed Order Total.");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      await purchaseService.create({
        supplierId,
        invoiceNumber: invoiceNumber.trim() || undefined,
        purchaseDate: purchaseDate
          ? new Date(`${purchaseDate}T12:00:00.000Z`).toISOString()
          : undefined,
        paidAmount: numericPaid,
        paymentMethod,
        items: validation.cleaned,
      });
      toast.success(
        `Recorded purchase with ${draftUnitCount} ${
          draftUnitCount === 1 ? "unit" : "units"
        }.`
      );
      router.push("/purchases");
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to record purchase."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Record"
      titleMuted="Purchase"
      subtitle="Receive quantity-based stock from a supplier with optional upfront payment"
      actions={
        <Link
          href="/purchases"
          className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Purchases</span>
        </Link>
      }
    >
      {error && (
        <BackendNotice message={error.msg} isAuthError={error.auth} />
      )}

      <div className="gsap-bento-card bento-card p-5 sm:p-6 max-w-5xl">
        <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
            <Truck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-[15.5px] font-semibold text-zinc-900">
              Inbound Stock Intake
            </h2>
            <p className="text-xs text-zinc-400">
              Quantity-based purchase order with supplier payment tracking
            </p>
          </div>
        </div>

        {loading ? (
          <FormCardSkeleton />
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Supplier
                </label>
                <SearchableSelect
                  required
                  value={supplierId}
                  onChange={setSupplierId}
                  options={suppliers.map((s) => ({
                    value: s.id,
                    label: s.name,
                    sublabel: s.phone,
                    keywords: `${s.name} ${s.phone}`,
                  }))}
                  onSearch={async (q) => {
                    const res = await supplierService.getAll({
                      search: q || undefined,
                      limit: 50,
                    });
                    const list = Array.isArray(res.data) ? res.data : [];
                    return list.map((s) => ({
                      value: s.id,
                      label: s.name,
                      sublabel: s.phone,
                      keywords: `${s.name} ${s.phone}`,
                    }));
                  }}
                  placeholder="Select supplier..."
                  searchPlaceholder="Search supplier name or phone..."
                  ariaLabel="Supplier"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Supplier Invoice # (optional)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="PUR-20261220-A1B2"
                    className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#0D7A47]"
                  />
                  <button
                    type="button"
                    onClick={handleAutoInvoiceNumber}
                    title="Auto-generate invoice number"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-[#E7F4ED] px-2.5 py-2 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] transition-colors cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Auto</span>
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Purchase Date
                </label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#0D7A47]"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-700">
                  Purchase Items ({draftItems.length} rows · {draftUnitCount}{" "}
                  {draftUnitCount === 1 ? "unit" : "units"})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      {
                        ...EMPTY_PURCHASE_ITEM,
                        productId: products[0]?.id || "",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-xs font-semibold text-[#0D7A47] hover:bg-[#d7eee2] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Row</span>
                </button>
              </div>

              <PurchaseItemList
                items={draftItems}
                products={products}
                maxHeightClass="max-h-96"
                onUpdateItem={updateDraftItem}
                onDuplicateRow={handleDuplicateRow}
                onRemoveRow={(idx) =>
                  setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                }
              />
            </div>

            <PurchasePaymentSection
              orderTotal={draftTotal}
              paidAmount={paidAmount}
              paymentMethod={paymentMethod}
              onPaidAmountChange={setPaidAmount}
              onPaymentMethodChange={setPaymentMethod}
            />

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-zinc-100">
              <Link
                href="/purchases"
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {submitting
                    ? `Saving ${draftUnitCount} ${
                        draftUnitCount === 1 ? "unit" : "units"
                      }...`
                    : "Save Purchase Order"}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
