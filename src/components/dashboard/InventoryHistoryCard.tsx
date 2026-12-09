"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  Monitor,
  Mouse,
  HardDrive,
  Headphones,
  Cpu,
} from "lucide-react";
import { InventoryHistoryItem, StockMovementStatus } from "@/types/inventory";
import { CardExpandButton } from "@/components/ui/CardExpandButton";
import { MobileRowsSkeleton, TableRowsSkeleton } from "@/components/ui/Skeleton";

interface InventoryHistoryCardProps {
  items: InventoryHistoryItem[];
  hideValuation?: boolean;
  loading?: boolean;
  onInspectAll?: () => void;
}

function CategoryIcon({
  category,
}: {
  category: InventoryHistoryItem["category"];
}) {
  switch (category) {
    case "displays":
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pink-50 text-pink-500 border border-pink-100 transition-transform duration-200 group-hover:scale-105">
          <Monitor className="h-4 w-4" strokeWidth={2} />
        </span>
      );
    case "peripherals":
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 border border-blue-100 transition-transform duration-200 group-hover:scale-105">
          <Mouse className="h-4 w-4" strokeWidth={2} />
        </span>
      );
    case "storage":
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600 border border-amber-100 transition-transform duration-200 group-hover:scale-105">
          <HardDrive className="h-4 w-4" strokeWidth={2} />
        </span>
      );
    case "audio":
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#0D7A47] border border-emerald-100 transition-transform duration-200 group-hover:scale-105">
          <Headphones className="h-4 w-4" strokeWidth={2} />
        </span>
      );
    default:
      return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200 transition-transform duration-200 group-hover:scale-105">
          <Cpu className="h-4 w-4" strokeWidth={2} />
        </span>
      );
  }
}

function StatusBadge({
  status,
  highlighted,
}: {
  status: StockMovementStatus;
  highlighted: boolean;
}) {
  const dotColor =
    status === "Low Stock" || status === "Damaged"
      ? "bg-amber-500"
      : status === "Sold" || status === "Restocked"
        ? "bg-blue-500"
        : "bg-[#22C55E]";

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-medium transition-all duration-200 ${
        highlighted
          ? "bg-[#EFF8F3] text-zinc-900 shadow-2xs"
          : "text-zinc-700"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      <span>{status}</span>
    </span>
  );
}

export function InventoryHistoryCard({
  items,
  hideValuation = false,
  loading = false,
  onInspectAll,
}: InventoryHistoryCardProps) {
  const [selectedRowId, setSelectedRowId] = useState<string>(
    items[1]?.id ?? items[0]?.id ?? ""
  );
  const tbodyRef = useRef<HTMLTableSectionElement>(null);

  // Staggered GSAP entrance whenever items list updates
  useEffect(() => {
    if (!tbodyRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".gsap-history-row",
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.42,
          stagger: 0.055,
          ease: "power2.out",
        }
      );
    }, tbodyRef);

    return () => ctx.revert();
  }, [items]);

  return (
    <div className="gsap-bento-card bento-card p-5 sm:p-6 flex flex-col justify-between h-full transition-shadow duration-300 hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15.5px] font-semibold text-zinc-900 leading-tight">
            Recent Inventory Units
          </h2>
          <p className="mt-0.5 text-[12px] text-zinc-400">
            Serialized stock &amp; hardware movements
          </p>
        </div>
        <CardExpandButton
          label="View all serialized inventory"
          onClick={onInspectAll}
        />
      </div>

      {/* Mobile Card List (< sm) */}
      <div className="mt-4 space-y-2.5 sm:hidden">
        {loading && items.length === 0 ? (
          <MobileRowsSkeleton count={4} />
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-400">
            No serialized inventory units recorded yet.
          </p>
        ) : (
          items.slice(0, 4).map((item) => {
            const isHighlighted = item.id === selectedRowId;
            const isPositive = !item.deltaPercent.startsWith("-");
            return (
              <div
                key={item.id}
                onClick={() => setSelectedRowId(item.id)}
                className="gsap-history-row flex items-center justify-between gap-3 rounded-2xl bg-[#F8F9FA] p-3 border border-zinc-200/50 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CategoryIcon category={item.category} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-zinc-900 truncate">
                      {item.name}
                    </p>
                    <p
                      className={`text-[11px] font-medium truncate tabular-nums ${
                        isPositive ? "text-zinc-400" : "text-amber-600"
                      }`}
                    >
                      {item.sku} · {item.date}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  {!hideValuation && (
                    <p className="text-[13px] font-semibold text-zinc-900 tabular-nums">
                      ৳
                      {item.valueUsd.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  )}
                  <StatusBadge
                    status={item.status}
                    highlighted={isHighlighted}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop/Tablet Table (sm+) */}
      <div className="hidden sm:block mt-4 overflow-x-auto thin-scrollbar">
        <table className="w-full min-w-[540px] border-collapse text-left">
          <thead>
            <tr className="text-[11.5px] font-medium text-zinc-400">
              <th className="pb-3 font-medium">Product &amp; Serial</th>
              <th className="pb-3 font-medium">Date</th>
              <th className="pb-3 font-medium">Condition / Time</th>
              <th className="pb-3 font-medium">Status</th>
              {!hideValuation && (
                <th className="pb-3 font-medium text-right">Unit Value</th>
              )}
            </tr>
          </thead>
          <tbody ref={tbodyRef} className="divide-y divide-zinc-100/80">
            {loading && items.length === 0 ? (
              <TableRowsSkeleton rows={4} cols={hideValuation ? 4 : 5} />
            ) : items.length === 0 ? (
              <tr>
                <td
                  colSpan={hideValuation ? 4 : 5}
                  className="py-8 text-center text-xs text-zinc-400"
                >
                  No serialized inventory units recorded yet.
                </td>
              </tr>
            ) : (
              items.slice(0, 4).map((item) => {
                const isHighlighted = item.id === selectedRowId;
                const isPositive = !item.deltaPercent.startsWith("-");

                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedRowId(item.id)}
                    onMouseEnter={() => setSelectedRowId(item.id)}
                    className="gsap-history-row group cursor-pointer transition-colors hover:bg-zinc-50/80"
                  >
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-3">
                        <CategoryIcon category={item.category} />
                        <div>
                          <p className="text-[13.5px] font-medium text-zinc-900 leading-snug">
                            {item.name}
                          </p>
                          <p
                            className={`text-[11px] font-medium tabular-nums ${
                              isPositive ? "text-zinc-400" : "text-amber-600"
                            }`}
                          >
                            {item.sku} · {item.warehouse}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 pr-4 text-[13px] font-medium text-zinc-700 whitespace-nowrap">
                      {item.date}
                    </td>

                    <td className="py-2.5 pr-4 text-[13px] font-medium text-zinc-700 whitespace-nowrap tabular-nums">
                      {item.time}
                    </td>

                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <StatusBadge
                        status={item.status}
                        highlighted={isHighlighted}
                      />
                    </td>

                    {!hideValuation && (
                      <td className="py-2.5 text-right text-[13px] font-semibold text-zinc-900 whitespace-nowrap tabular-nums">
                        ৳
                        {item.valueUsd.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
