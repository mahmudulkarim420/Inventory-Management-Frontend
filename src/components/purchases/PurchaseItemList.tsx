"use client";

import { Copy, Trash2 } from "lucide-react";
import {
  Product,
  ProductCondition,
  PurchasePaymentStatus,
} from "@/services/backend";

export interface DraftPurchaseItem {
  productId: string;
  condition: ProductCondition;
  quantity: string;
  purchasePrice: string;
}

export const EMPTY_PURCHASE_ITEM: DraftPurchaseItem = {
  productId: "",
  condition: "NEW",
  quantity: "1",
  purchasePrice: "",
};

export function getDraftPurchaseUnitCount(items: DraftPurchaseItem[]): number {
  return items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0;
    return sum + (qty > 0 ? qty : 0);
  }, 0);
}

export function getDraftPurchaseTotal(items: DraftPurchaseItem[]): number {
  return items.reduce((sum, item) => {
    const unitCost = Number(item.purchasePrice) || 0;
    const qty = Math.max(0, Number(item.quantity) || 0);
    return sum + unitCost * qty;
  }, 0);
}

export function getPurchasePaymentStatus(
  totalAmount: number,
  paidAmount: number
): PurchasePaymentStatus {
  const safeTotal = Math.max(0, Number(totalAmount) || 0);
  const safePaid = Math.max(0, Number(paidAmount) || 0);
  if (safeTotal > 0 && safePaid >= safeTotal) return "PAID";
  if (safePaid > 0) return "PARTIAL";
  return "UNPAID";
}

export function validateDraftPurchaseItems(
  items: DraftPurchaseItem[],
  products: Product[] = []
): {
  valid: boolean;
  error?: string;
  cleaned: Array<{
    productId: string;
    condition: ProductCondition;
    quantity: number;
    purchasePrice: number;
  }>;
} {
  if (items.length === 0) {
    return {
      valid: false,
      error: "Add at least one purchase item.",
      cleaned: [],
    };
  }

  const cleaned: Array<{
    productId: string;
    condition: ProductCondition;
    quantity: number;
    purchasePrice: number;
  }> = [];

  for (let i = 0; i < items.length; i++) {
    const row = items[i];
    const rowNum = i + 1;
    if (!row.productId) {
      return {
        valid: false,
        error: `Select a product for row ${rowNum}.`,
        cleaned: [],
      };
    }
    const matchedProduct = products.find((p) => p.id === row.productId);
    const unitType = matchedProduct?.unit || "PCS";
    const qty = Number(row.quantity);
    if (unitType === "KG") {
      if (!Number.isFinite(qty) || qty < 0.001) {
        return {
          valid: false,
          error: `Quantity must be at least 0.001 KG for row ${rowNum}.`,
          cleaned: [],
        };
      }
    } else if (!Number.isInteger(qty) || qty < 1) {
      return {
        valid: false,
        error: `Quantity must be a whole number of at least 1 PCS for row ${rowNum}.`,
        cleaned: [],
      };
    }
    const price = Number(row.purchasePrice);
    if (!Number.isFinite(price) || price <= 0) {
      return {
        valid: false,
        error: `Enter a valid unit cost (> 0) for row ${rowNum}.`,
        cleaned: [],
      };
    }

    cleaned.push({
      productId: row.productId,
      condition: row.condition,
      quantity: qty,
      purchasePrice: price,
    });
  }

  return { valid: true, cleaned };
}

interface PurchaseItemListProps {
  items: DraftPurchaseItem[];
  products: Product[];
  maxHeightClass?: string;
  onUpdateItem: (idx: number, patch: Partial<DraftPurchaseItem>) => void;
  onDuplicateRow: (idx: number) => void;
  onRemoveRow: (idx: number) => void;
}

/**
 * Pure quantity-based purchase line-item editor:
 * Product | Condition (NEW/USED) | Quantity | Unit Cost | Line Total (Qty × Cost)
 */
export function PurchaseItemList({
  items,
  products,
  maxHeightClass = "max-h-72",
  onUpdateItem,
  onDuplicateRow,
  onRemoveRow,
}: PurchaseItemListProps) {
  return (
    <div
      className={`${maxHeightClass} overflow-y-auto space-y-2.5 pr-1 thin-scrollbar`}
    >
      {items.map((item, idx) => {
        const selectedProduct = products.find((p) => p.id === item.productId);
        const unitType = selectedProduct?.unit || "PCS";
        const isKg = unitType === "KG";
        const unitCost = Number(item.purchasePrice) || 0;
        const qty = Math.max(0, Number(item.quantity) || 0);
        const lineTotal = unitCost * qty;

        return (
          <div
            key={idx}
            className="rounded-2xl p-3 border bg-[#F7F8FA] border-zinc-200/70 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(180px,1.8fr)_minmax(96px,0.8fr)_minmax(106px,0.9fr)_minmax(112px,1fr)_minmax(112px,1fr)_auto] gap-2.5 items-end">
              <label className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Product
                </span>
                <select
                  required
                  value={item.productId}
                  onChange={(e) => {
                    const nextProd = products.find(
                      (p) => p.id === e.target.value
                    );
                    const nextUnit = nextProd?.unit || "PCS";
                    onUpdateItem(idx, {
                      productId: e.target.value,
                      quantity:
                        nextUnit === "PCS" && !Number.isInteger(Number(item.quantity))
                          ? String(Math.max(1, Math.round(Number(item.quantity) || 1)))
                          : item.quantity,
                    });
                  }}
                  aria-label={`Product for row ${idx + 1}`}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#0D7A47]"
                >
                  <option value="">Select product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit || "PCS"})
                    </option>
                  ))}
                </select>
              </label>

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
                  aria-label={`Condition for row ${idx + 1}`}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0D7A47]"
                >
                  <option value="NEW">NEW</option>
                  <option value="USED">USED</option>
                </select>
              </label>

              <label className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Quantity ({unitType})
                </span>
                <div className="flex items-center rounded-xl border border-zinc-200 bg-white focus-within:border-[#0D7A47] overflow-hidden">
                  <input
                    type="number"
                    required
                    min={isKg ? 0.001 : 1}
                    step={isKg ? "0.001" : "1"}
                    value={item.quantity}
                    onChange={(e) =>
                      onUpdateItem(idx, { quantity: e.target.value })
                    }
                    placeholder={isKg ? "1.5" : "1"}
                    aria-label={`Quantity for row ${idx + 1}`}
                    className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs font-semibold text-zinc-900 tabular-nums outline-none"
                  />
                  {isKg && (
                    <span className="shrink-0 bg-zinc-100 border-l border-zinc-200 px-2 py-2 text-[10.5px] font-semibold text-zinc-600">
                      KG
                    </span>
                  )}
                </div>
              </label>

              <label className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Unit Cost
                </span>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={item.purchasePrice}
                  onChange={(e) =>
                    onUpdateItem(idx, { purchasePrice: e.target.value })
                  }
                  placeholder="৳ Unit Cost"
                  aria-label={`Unit cost for row ${idx + 1}`}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs tabular-nums outline-none focus:border-[#0D7A47]"
                />
              </label>

              <div className="min-w-0 flex flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-zinc-500">
                  Line Total
                </span>
                <div className="rounded-xl border border-[#0D7A47]/20 bg-[#E7F4ED]/60 px-2.5 py-2 text-xs font-semibold text-[#0D7A47] tabular-nums truncate">
                  ৳
                  {lineTotal.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-1 pb-0.5">
                <button
                  type="button"
                  onClick={() => onDuplicateRow(idx)}
                  title="Duplicate Row"
                  aria-label={`Duplicate row ${idx + 1}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveRow(idx)}
                    title="Remove Row"
                    aria-label={`Remove row ${idx + 1}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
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
