"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Search, X, Package } from "lucide-react";
import { InventoryHistoryItem } from "@/types/inventory";

interface QuickSearchModalProps {
  open: boolean;
  items: InventoryHistoryItem[];
  onClose: () => void;
}

export function QuickSearchModal({
  open,
  items,
  onClose,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState("");
  const overlayRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isClosingRef = useRef(false);

  useEffect(() => {
    if (!open || !overlayRef.current || !boxRef.current) return;
    isClosingRef.current = false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        overlayRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.24, ease: "power2.out" }
      );
      gsap.fromTo(
        boxRef.current,
        { opacity: 0, y: -18, scale: 0.95 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.34,
          ease: "back.out(1.4)",
        }
      );
      gsap.fromTo(
        ".gsap-search-row",
        { opacity: 0, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.24,
          stagger: 0.04,
          delay: 0.1,
          ease: "power2.out",
        }
      );
    });
    return () => ctx.revert();
  }, [open]);

  const handleAnimatedClose = () => {
    if (isClosingRef.current) return;
    if (
      !overlayRef.current ||
      !boxRef.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      onClose();
      return;
    }

    isClosingRef.current = true;
    gsap.to(boxRef.current, {
      opacity: 0,
      y: -12,
      scale: 0.96,
      duration: 0.2,
      ease: "power2.in",
    });
    gsap.to(overlayRef.current, {
      opacity: 0,
      duration: 0.2,
      ease: "power2.in",
      onComplete: () => {
        isClosingRef.current = false;
        onClose();
      },
    });
  };

  if (!open) return null;

  const filtered = items.filter(
    (item) =>
      item.name.toLowerCase().includes(query.toLowerCase()) ||
      item.sku.toLowerCase().includes(query.toLowerCase()) ||
      item.warehouse.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/35 backdrop-blur-[3px] pt-24 p-4"
      onClick={handleAnimatedClose}
    >
      <div
        ref={boxRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[24px] bg-white p-4 shadow-[0_24px_60px_rgba(15,23,42,0.18)] border border-zinc-200/80"
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-100 pb-3 px-1">
          <Search className="h-4 w-4 text-[#0D7A47]" />
          <input
            type="text"
            autoFocus
            placeholder="Search SKU, serial number, product name, or category..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") handleAnimatedClose();
            }}
            className="flex-1 bg-transparent text-[14px] text-zinc-900 placeholder:text-zinc-400 outline-none"
          />
          <button
            type="button"
            onClick={handleAnimatedClose}
            aria-label="Close search"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div
          ref={listRef}
          className="mt-3 max-h-64 overflow-y-auto space-y-1.5 thin-scrollbar"
        >
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-zinc-400">
              No matching inventory SKUs found.
            </p>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="gsap-search-row flex items-center justify-between rounded-xl px-3 py-2.5 hover:bg-[#F6F7F9] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E7F4ED] text-[#0D7A47]">
                    <Package className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-medium text-zinc-900">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {item.sku} · {item.warehouse}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[13px] font-semibold text-zinc-900 tabular-nums">
                    ${item.valueUsd.toLocaleString("en-US")}
                  </p>
                  <p className="text-[11px] text-zinc-400 tabular-nums">
                    {item.quantity} units
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
