"use client";

import { Plus, Sparkles } from "lucide-react";
import { Product, ProductCondition } from "@/services/backend";

interface BulkSerialDrawerProps {
  products: Product[];
  productId: string;
  condition: ProductCondition;
  purchasePrice: string;
  warrantyDays: string;
  serialText: string;
  detectedCount: number;
  onProductChange: (value: string) => void;
  onConditionChange: (value: ProductCondition) => void;
  onPurchasePriceChange: (value: string) => void;
  onWarrantyDaysChange: (value: string) => void;
  onSerialTextChange: (value: string) => void;
  onAutoGenerate: () => void;
  onInsert: () => void;
}

/**
 * Reusable scanner/paste bulk serial intake drawer shared by /purchases modal and /purchases/new.
 */
export function BulkSerialDrawer({
  products,
  productId,
  condition,
  purchasePrice,
  warrantyDays,
  serialText,
  detectedCount,
  onProductChange,
  onConditionChange,
  onPurchasePriceChange,
  onWarrantyDaysChange,
  onSerialTextChange,
  onAutoGenerate,
  onInsert,
}: BulkSerialDrawerProps) {
  return (
    <div className="rounded-2xl border border-[#0D7A47]/25 bg-[#F4FBF7] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#0D7A47]">
            Fast Scanner &amp; Paste Mode
          </p>
          <p className="text-[11px] text-zinc-500">
            Set shared details once, then scan or paste up to 500+ serials
          </p>
        </div>
        <button
          type="button"
          onClick={onAutoGenerate}
          title="Auto-generate unique serial line"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white border border-[#0D7A47]/30 px-2.5 py-1 text-[11px] font-semibold text-[#0D7A47] hover:bg-[#E7F4ED] cursor-pointer"
        >
          <Sparkles className="h-3 w-3" />
          <span>Auto</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <select
          value={productId}
          onChange={(e) => onProductChange(e.target.value)}
          aria-label="Bulk Product"
          className="sm:col-span-2 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
        >
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={condition}
          onChange={(e) =>
            onConditionChange(e.target.value as ProductCondition)
          }
          aria-label="Bulk Condition"
          className="rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
        >
          <option value="NEW">NEW</option>
          <option value="USED">USED</option>
        </select>
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="number"
            min={1}
            step="0.01"
            value={purchasePrice}
            onChange={(e) => onPurchasePriceChange(e.target.value)}
            placeholder="Cost (৳)"
            aria-label="Bulk Cost"
            className="min-w-0 rounded-xl border border-zinc-200 bg-white px-2 py-2 text-xs outline-none focus:border-[#0D7A47]"
          />
          <input
            type="number"
            min={0}
            value={warrantyDays}
            onChange={(e) => onWarrantyDaysChange(e.target.value)}
            placeholder="Days"
            aria-label="Bulk Warranty days"
            className="min-w-0 rounded-xl border border-zinc-200 bg-white px-2 py-2 text-xs outline-none focus:border-[#0D7A47]"
          />
        </div>
      </div>

      <div>
        <textarea
          rows={4}
          value={serialText}
          onChange={(e) => onSerialTextChange(e.target.value)}
          placeholder="Scan barcodes or paste serial numbers (one per line or comma-separated, supports 500+ units)..."
          className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#0D7A47] resize-y"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-zinc-600 tabular-nums">
            <strong className="text-[#0D7A47]">{detectedCount}</strong> valid
            unique {detectedCount === 1 ? "serial" : "serials"} detected
          </span>
          <button
            type="button"
            disabled={detectedCount === 0}
            onClick={onInsert}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>
              Insert {detectedCount} {detectedCount === 1 ? "Unit" : "Units"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
