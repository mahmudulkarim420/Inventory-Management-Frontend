"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BulkSerialDrawer } from "@/components/purchases/BulkSerialDrawer";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { FormCardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError, getActionErrorMessage } from "@/lib/api";
import {
  createUniqueSerial,
  DraftPurchaseItem,
  EMPTY_PURCHASE_ITEM,
  parseBulkSerialLines,
  validateDraftPurchaseItems,
} from "@/lib/purchaseSerials";
import {
  Product,
  ProductCondition,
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
  const [notes, setNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>([
    { ...EMPTY_PURCHASE_ITEM },
  ]);

  const serialInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  // Bulk Add Serials Drawer state (supports up to 500+ units)
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkProductId, setBulkProductId] = useState("");
  const [bulkCondition, setBulkCondition] = useState<ProductCondition>("NEW");
  const [bulkPurchasePrice, setBulkPurchasePrice] = useState("120");
  const [bulkWarrantyDays, setBulkWarrantyDays] = useState("365");
  const [bulkSerialText, setBulkSerialText] = useState("");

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
          setBulkProductId(prodList[0].id);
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
    const nextIdx = idx + 1;
    const cloned: DraftPurchaseItem = {
      productId: source.productId,
      serialNumber: "",
      condition: source.condition,
      purchasePrice: source.purchasePrice,
      warrantyDays: source.warrantyDays,
    };
    setDraftItems((prev) => [
      ...prev.slice(0, nextIdx),
      cloned,
      ...prev.slice(nextIdx),
    ]);
    requestAnimationFrame(() => {
      const target = serialInputRefs.current[nextIdx];
      target?.focus();
      target?.scrollIntoView({ block: "nearest" });
    });
  };

  const parsedBulkSerials = useMemo(
    () => parseBulkSerialLines(bulkSerialText, draftItems),
    [bulkSerialText, draftItems]
  );

  const handleAutoSerialRow = (idx: number) => {
    const used = new Set<string>([
      ...draftItems.map((d) => d.serialNumber.trim().toLowerCase()),
      ...parsedBulkSerials.map((s) => s.toLowerCase()),
    ]);
    updateDraftItem(idx, { serialNumber: createUniqueSerial(used) });
  };

  const handleAutoSerialBulk = () => {
    const used = new Set<string>([
      ...draftItems.map((d) => d.serialNumber.trim().toLowerCase()),
      ...parsedBulkSerials.map((s) => s.toLowerCase()),
    ]);
    const generated = createUniqueSerial(used);
    setBulkSerialText((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n${generated}\n` : `${generated}\n`;
    });
  };

  const handleInsertBulkSerials = () => {
    if (!bulkProductId) {
      toast.error("Select a product for bulk serials.");
      return;
    }
    if (!Number(bulkPurchasePrice) || Number(bulkPurchasePrice) <= 0) {
      toast.error("Enter a valid purchase price for bulk units.");
      return;
    }
    if (parsedBulkSerials.length === 0) {
      toast.error("Paste or scan at least one unique serial number.");
      return;
    }

    const newRows: DraftPurchaseItem[] = parsedBulkSerials.map((sn) => ({
      productId: bulkProductId,
      serialNumber: sn,
      condition: bulkCondition,
      purchasePrice: bulkPurchasePrice,
      warrantyDays: bulkWarrantyDays,
    }));

    setDraftItems((prev) => {
      const isSingleEmpty =
        prev.length === 1 && !prev[0].serialNumber.trim();
      return isSingleEmpty ? newRows : [...prev, ...newRows];
    });
    setBulkSerialText("");
    setBulkOpen(false);
    toast.success(
      `Inserted ${newRows.length} serialized ${
        newRows.length === 1 ? "unit" : "units"
      }.`
    );
  };

  const draftTotal = draftItems.reduce(
    (sum, item) => sum + (Number(item.purchasePrice) || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    if (!supplierId) {
      toast.error("Select a supplier first.");
      return;
    }

    const validation = validateDraftPurchaseItems(draftItems);
    if (!validation.valid) {
      toast.error(validation.error || "Please check purchase items.");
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
        notes: notes.trim() || undefined,
        items: validation.cleaned,
      });
      toast.success(
        `Recorded purchase with ${validation.cleaned.length} serialized ${
          validation.cleaned.length === 1 ? "unit" : "units"
        }.`
      );
      router.push("/inventory");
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
      subtitle="Receive new serialized hardware units from a supplier"
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/inventory"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Serial Inventory</span>
          </Link>
        </div>
      }
    >
      {error && (
        <BackendNotice message={error.msg} isAuthError={error.auth} />
      )}

      <div className="gsap-bento-card bento-card p-5 sm:p-6 max-w-4xl">
        <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
            <Truck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-[15.5px] font-semibold text-zinc-900">
              Inbound Serialized Units
            </h2>
            <p className="text-xs text-zinc-400">
              Each item recorded creates an AVAILABLE unit in Serial Inventory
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
                  Invoice Number (optional)
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="PO-2026-001"
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Purchase Date
                </label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Batch details or supplier reference"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-700">
                  Serialized Units ({draftItems.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBulkOpen((prev) => {
                        const next = !prev;
                        if (next && !bulkProductId && products[0]?.id) {
                          setBulkProductId(products[0].id);
                        }
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      bulkOpen
                        ? "bg-[#0D7A47] text-white"
                        : "bg-[#F5F6F8] text-zinc-700 border border-zinc-200/80 hover:bg-zinc-100"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Bulk Add Serials</span>
                  </button>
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
                    <span>Add Unit Row</span>
                  </button>
                </div>
              </div>

              {bulkOpen && (
                <BulkSerialDrawer
                  products={products}
                  productId={bulkProductId}
                  condition={bulkCondition}
                  purchasePrice={bulkPurchasePrice}
                  warrantyDays={bulkWarrantyDays}
                  serialText={bulkSerialText}
                  detectedCount={parsedBulkSerials.length}
                  onProductChange={setBulkProductId}
                  onConditionChange={setBulkCondition}
                  onPurchasePriceChange={setBulkPurchasePrice}
                  onWarrantyDaysChange={setBulkWarrantyDays}
                  onSerialTextChange={setBulkSerialText}
                  onAutoGenerate={handleAutoSerialBulk}
                  onInsert={handleInsertBulkSerials}
                />
              )}

              <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1 thin-scrollbar">
                {draftItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[#F8F9FA] p-3 border border-zinc-200/60 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        required
                        value={item.productId}
                        onChange={(e) =>
                          updateDraftItem(idx, { productId: e.target.value })
                        }
                        aria-label="Product"
                        className="rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                      >
                        <option value="">Select product</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <input
                          ref={(el) => {
                            serialInputRefs.current[idx] = el;
                          }}
                          type="text"
                          required
                          value={item.serialNumber}
                          onChange={(e) =>
                            updateDraftItem(idx, {
                              serialNumber: e.target.value,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleDuplicateRow(idx);
                            }
                          }}
                          placeholder="Scan or enter serial (Enter for next)"
                          className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 font-mono text-xs outline-none focus:border-[#0D7A47]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAutoSerialRow(idx)}
                          title="Auto-generate unique serial"
                          aria-label={`Auto-generate serial for row ${idx + 1}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>Auto</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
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
                          updateDraftItem(idx, {
                            purchasePrice: e.target.value,
                          })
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
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(idx)}
                          title="Duplicate Row"
                          aria-label="Duplicate Row"
                          className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-1.5 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span className="hidden sm:inline">Duplicate</span>
                        </button>
                        <button
                          type="button"
                          disabled={draftItems.length <= 1}
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="Remove unit row"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-100">
              <p className="text-xs text-zinc-500">
                Order Total:{" "}
                <strong className="text-sm text-zinc-900 tabular-nums">
                  ৳
                  {draftTotal.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </strong>
              </p>
              <div className="flex items-center gap-2.5">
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
                      ? `Saving ${draftItems.length} serialized ${
                          draftItems.length === 1 ? "unit" : "units"
                        }...`
                      : "Save Purchase Order"}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
