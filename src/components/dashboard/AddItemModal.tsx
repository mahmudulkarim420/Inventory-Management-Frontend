"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { X, PackagePlus } from "lucide-react";
import { InventoryHistoryItem, StockMovementStatus } from "@/types/inventory";

interface AddItemModalProps {
  open: boolean;
  onClose: () => void;
  onAddItem: (item: InventoryHistoryItem) => void;
}

export function AddItemModal({ open, onClose, onAddItem }: AddItemModalProps) {
  const [name, setName] = useState("");
  const [sku, setSku] = useState("SKU-5210");
  const [quantity, setQuantity] = useState("150");
  const [valueUsd, setValueUsd] = useState("14250");
  const [category, setCategory] =
    useState<InventoryHistoryItem["category"]>("electronics");
  const [status, setStatus] = useState<StockMovementStatus>("Restocked");

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !overlayRef.current || !dialogRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        overlayRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.22, ease: "power2.out" }
      );
      gsap.fromTo(
        dialogRef.current,
        { opacity: 0, y: 16, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "power3.out" }
      );
    });
    return () => ctx.revert();
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const qty = Math.max(1, Number(quantity) || 1);
    const val = Math.max(10, Number(valueUsd) || 100);

    onAddItem({
      id: `inv-${Date.now()}`,
      sku: sku.trim() || "SKU-9901",
      name: trimmedName,
      category,
      deltaPercent: "+14.50%",
      date: "17 Jun 2025",
      time: "09:15 AM",
      status,
      quantity: qty,
      valueUsd: val,
      warehouse: "WH-01 North",
    });

    setName("");
    onClose();
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-[0_24px_60px_rgba(15,23,42,0.18)] border border-zinc-200/80"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
              <PackagePlus className="h-4 w-4" strokeWidth={2} />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-zinc-900">
                Add Inventory Batch
              </h2>
              <p className="text-[12px] text-zinc-400">
                Updates live stock valuation & history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-zinc-600 mb-1">
              Item Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Keychron Q1 Pro Batch"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                SKU Code
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(
                    e.target.value as InventoryHistoryItem["category"]
                  )
                }
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              >
                <option value="electronics">Electronics</option>
                <option value="displays">Displays</option>
                <option value="peripherals">Peripherals</option>
                <option value="storage">Storage</option>
                <option value="audio">Audio</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Units
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Value (BDT)
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                value={valueUsd}
                onChange={(e) => setValueUsd(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-[13.5px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-600 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as StockMovementStatus)
                }
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-2.5 py-2.5 text-[13px] text-zinc-900 outline-none focus:border-[#0D7A47] focus:bg-white transition-colors"
              >
                <option value="Restocked">Restocked</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-[13px] font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(13,122,71,0.28)] hover:bg-[#096138] transition-colors cursor-pointer"
            >
              Add to Stock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
