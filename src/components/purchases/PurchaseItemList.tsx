"use client";

import type { MutableRefObject } from "react";
import { Barcode, Copy, Layers, Sparkles, Trash2 } from "lucide-react";
import { DraftPurchaseItem } from "@/lib/purchaseSerials";
import { Product, ProductCondition } from "@/services/backend";

interface PurchaseItemListProps {
  items: DraftPurchaseItem[];
  products: Product[];
  serialInputRefs: MutableRefObject<Record<number, HTMLInputElement | null>>;
  maxHeightClass?: string;
  onUpdateItem: (idx: number, patch: Partial<DraftPurchaseItem>) => void;
  onDuplicateRow: (idx: number) => void;
  onAutoCodeRow: (idx: number) => void;
  onRemoveRow: (idx: number) => void;
}

/**
 * Shared hybrid purchase line-item editor supporting both Serialized (SN)
 * and Bulk Quantity (Batch/SKU) intake modes.
 */
export function PurchaseItemList({
  items,
  products,
  serialInputRefs,
  maxHeightClass = "max-h-72",
  onUpdateItem,
  onDuplicateRow,
  onAutoCodeRow,
  onRemoveRow,
}: PurchaseItemListProps) {
  return (
    <div className={`${maxHeightClass} overflow-y-auto space-y-2.5 pr-1 thin-scrollbar`}>
      {items.map((item, idx) => {
        const unitCost = Number(item.purchasePrice) || 0;
        const qty = item.isSerialized
          ? 1
          : Math.max(1, Math.floor(Number(item.quantity) || 1));
        const lineTotal = unitCost * qty;

        return (
          <div
            key={idx}
            className={`rounded-2xl p-3 border space-y-2.5 ${
              item.isSerialized
                ? "bg-[#F7F8FA] border-zinc-200/60"
                : "bg-[#F4FBF7]/75 border-[#0D7A47]/25"
            }`}
          >
            {/* Row Header: Mode Toggle + Line Total */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex rounded-full bg-white border border-zinc-200/80 p-0.5 text-[10.5px] font-semibold"
                role="group"
                aria-label={`Intake mode for row ${idx + 1}`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItem(idx, { isSerialized: true, quantity: "1" })
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                    item.isSerialized
                      ? "bg-[#0D7A47] text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Barcode className="h-3 w-3" />
                  <span>Serialized (Individual SN)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItem(idx, {
                      isSerialized: false,
                      quantity:
                        Number(item.quantity) > 1 ? item.quantity : "10",
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                    !item.isSerialized
                      ? "bg-[#0D7A47] text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  <span>Bulk Quantity (Batch/SKU)</span>
                </button>
              </div>

              {!item.isSerialized && (
                <span className="ml-auto max-w-full text-right text-[11px] font-medium text-zinc-600 tabular-nums whitespace-nowrap">
                  Line Total:{" "}
                  <strong className="font-semibold text-[#0D7A47]">
                    ৳
                    {lineTotal.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>{" "}
                  <span className="text-zinc-400">
                    (৳{unitCost.toFixed(2)} × {qty})
                  </span>
                </span>
              )}
            </div>

            {/* Product + Serial / Optional Batch Code */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                required
                value={item.productId}
                onChange={(e) =>
                  onUpdateItem(idx, { productId: e.target.value })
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

              <div className="flex items-center gap-1.5">
                <input
                  ref={(el) => {
                    serialInputRefs.current[idx] = el;
                  }}
                  type="text"
                  required={item.isSerialized}
                  minLength={item.isSerialized ? 2 : undefined}
                  value={item.serialNumber}
                  onChange={(e) =>
                    onUpdateItem(idx, { serialNumber: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && item.isSerialized) {
                      e.preventDefault();
                      onDuplicateRow(idx);
                    }
                  }}
                  placeholder={
                    item.isSerialized
                      ? "Scan or enter serial (Enter for next)"
                      : "Batch / SKU Code (auto if blank)"
                  }
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#0D7A47]"
                />
                <button
                  type="button"
                  onClick={() => onAutoCodeRow(idx)}
                  title={
                    item.isSerialized
                      ? "Auto-generate unique serial"
                      : "Auto-generate Batch/SKU code"
                  }
                  aria-label={
                    item.isSerialized
                      ? `Auto-generate serial for row ${idx + 1}`
                      : `Auto-generate batch SKU for row ${idx + 1}`
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] hover:border-[#0D7A47]/30 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{item.isSerialized ? "Auto-SN" : "Auto"}</span>
                </button>
              </div>
            </div>

            {/* Condition + Quantity (for Batch) + Purchase Price + Warranty + Row Actions */}
            <div
              className={`grid gap-2 items-start ${
                item.isSerialized
                  ? "grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto]"
                  : "grid-cols-2 sm:grid-cols-[minmax(84px,0.75fr)_1fr_minmax(110px,1fr)_1fr_auto]"
              }`}
            >
              {!item.isSerialized && (
                <label className="min-w-0 flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                    Quantity
                  </span>
                  <input
                    type="number"
                    required
                    min={1}
                    step={1}
                    value={item.quantity}
                    onChange={(e) =>
                      onUpdateItem(idx, { quantity: e.target.value })
                    }
                    placeholder="Qty"
                    aria-label="Quantity"
                    title="Batch Quantity"
                    className="w-full min-w-[84px] rounded-xl border border-[#0D7A47]/40 bg-white px-2.5 py-2 text-xs font-semibold text-zinc-900 tabular-nums outline-none focus:border-[#0D7A47]"
                  />
                </label>
              )}

              <label className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Condition
                </span>
                <select
                  value={item.condition}
                  onChange={(e) =>
                    onUpdateItem(idx, {
                      condition: e.target.value as ProductCondition,
                    })
                  }
                  aria-label="Condition"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                >
                  <option value="NEW">NEW</option>
                  <option value="USED">USED</option>
                </select>
              </label>

              <label className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Unit Cost
                </span>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={item.purchasePrice}
                  onChange={(e) =>
                    onUpdateItem(idx, { purchasePrice: e.target.value })
                  }
                  placeholder="Unit Cost (৳)"
                  aria-label="Unit Purchase Price"
                  className="w-full min-w-[96px] rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs tabular-nums outline-none focus:border-[#0D7A47]"
                />
              </label>

              <label className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Warranty
                </span>
                <input
                  type="number"
                  min={0}
                  value={item.warrantyDays}
                  onChange={(e) =>
                    onUpdateItem(idx, { warrantyDays: e.target.value })
                  }
                  placeholder="Days"
                  aria-label="Warranty days"
                  className="w-full min-w-[84px] rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs tabular-nums outline-none focus:border-[#0D7A47]"
                />
              </label>

              <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1 sm:pt-5">
                <button
                  type="button"
                  onClick={() => onDuplicateRow(idx)}
                  title="Duplicate Row"
                  aria-label="Duplicate Row"
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-1.5 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  <span className="hidden sm:inline">Duplicate</span>
                </button>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveRow(idx)}
                    aria-label="Remove item row"
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
