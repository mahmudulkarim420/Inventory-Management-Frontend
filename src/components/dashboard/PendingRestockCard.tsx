"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { PackagePlus } from "lucide-react";
import { SupplierProfile } from "@/types/inventory";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { CardExpandButton } from "@/components/ui/CardExpandButton";

interface PendingRestockCardProps {
  customerDueValue: number;
  supplierDueValue?: number;
  dueInvoiceCount: number;
  suppliers?: SupplierProfile[];
  totalSupplierCount?: number;
  onInspectDue?: () => void;
  onInspectSupplierDue?: () => void;
  onInspectSuppliers?: () => void;
}

export function PendingRestockCard({
  customerDueValue,
  supplierDueValue = 0,
  dueInvoiceCount,
  suppliers = [],
  totalSupplierCount,
  onInspectDue,
  onInspectSupplierDue,
  onInspectSuppliers,
}: PendingRestockCardProps) {
  const [hoveredSupplierId, setHoveredSupplierId] = useState<string | null>(
    null
  );
  const stackRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!stackRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".gsap-avatar",
        { scale: 0.6, opacity: 0, x: -10 },
        {
          scale: 1,
          opacity: 1,
          x: 0,
          duration: 0.45,
          stagger: 0.06,
          delay: 0.3,
          ease: "back.out(1.8)",
        }
      );
    }, stackRef);

    return () => ctx.revert();
  }, [suppliers]);

  useEffect(() => {
    if (!badgeRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        badgeRef.current,
        { scale: 0.78, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.42,
          delay: 0.18,
          ease: "back.out(2)",
        }
      );
    });
    return () => ctx.revert();
  }, [customerDueValue, dueInvoiceCount]);

  const handleStackEnter = () => {
    if (!stackRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.to(stackRef.current.querySelectorAll(".gsap-avatar"), {
      x: (i) => i * 5,
      duration: 0.3,
      ease: "power2.out",
    });
  };

  const handleStackLeave = () => {
    setHoveredSupplierId(null);
    if (!stackRef.current) return;
    gsap.to(stackRef.current.querySelectorAll(".gsap-avatar"), {
      x: 0,
      duration: 0.35,
      ease: "power2.out",
    });
  };

  const visibleSuppliers = suppliers.slice(0, 4);
  const extraCount = Math.max(
    0,
    (totalSupplierCount ?? suppliers.length) - visibleSuppliers.length
  );
  const activeSupplier = visibleSuppliers.find(
    (s) => s.id === hoveredSupplierId
  );

  return (
    <div className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4 flex-1 transition-shadow duration-300 hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      {/* Top Section: Customer Due / Pending Due Invoices */}
      <div
        onClick={onInspectDue}
        className={onInspectDue ? "cursor-pointer group" : undefined}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-[#FAFBFB] text-zinc-700">
              <PackagePlus className="h-[17px] w-[17px]" strokeWidth={1.8} />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold text-zinc-900 leading-tight">
                Customer Due
              </h2>
              <p className="mt-0.5 text-[11.5px] text-zinc-400">
                Pending invoice collections
              </p>
            </div>
          </div>
          {onInspectDue && (
            <CardExpandButton
              label="Collect due payments"
              onClick={onInspectDue}
            />
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="text-[29px] font-bold tracking-tight text-zinc-900 leading-none">
            <AnimatedNumber
              value={customerDueValue}
              decimals={2}
              prefix="৳"
              mutedDecimals
              mutedDecimalClassName="text-zinc-400 font-semibold"
              duration={1.05}
            />
          </div>
          <span
            ref={badgeRef}
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              dueInvoiceCount > 0
                ? "bg-amber-500 text-white"
                : "bg-[#109255] text-white"
            }`}
          >
            {dueInvoiceCount === 0
              ? "All Settled"
              : `${dueInvoiceCount} Due ${
                  dueInvoiceCount === 1 ? "Invoice" : "Invoices"
                }`}
          </span>
        </div>

        {/* Supplier Due Summary (Payables) */}
        <div
          onClick={(e) => {
            if (onInspectSupplierDue) {
              e.stopPropagation();
              onInspectSupplierDue();
            }
          }}
          className={`mt-3.5 rounded-2xl border border-amber-200/70 bg-amber-50/60 px-3.5 py-2.5 flex items-center justify-between gap-2 ${
            onInspectSupplierDue ? "cursor-pointer hover:bg-amber-50" : ""
          }`}
        >
          <div>
            <p className="text-[11px] font-medium text-amber-800">
              Total Supplier Due
            </p>
            <p className="text-[10.5px] text-amber-600/90">
              Payables owed to vendors
            </p>
          </div>
          <div className="text-[15px] font-bold text-amber-700 tabular-nums">
            <AnimatedNumber
              value={supplierDueValue}
              decimals={2}
              prefix="৳"
              mutedDecimals
              duration={1.0}
            />
          </div>
        </div>
      </div>

      {/* Bottom Nested Card: Key Suppliers */}
      <div className="rounded-[18px] bg-[#F7F8FA] p-4 border border-zinc-200/50">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-zinc-900 leading-tight">
              Key Suppliers
            </h3>
            <p className="mt-0.5 text-[11.5px] text-zinc-400 transition-all duration-200">
              {activeSupplier
                ? `${activeSupplier.name} · ${activeSupplier.leadTime}`
                : `${totalSupplierCount ?? suppliers.length} active vendors`}
            </p>
          </div>
          <CardExpandButton
            label="View all suppliers"
            onClick={onInspectSuppliers}
          />
        </div>

        <div
          ref={stackRef}
          onMouseEnter={handleStackEnter}
          onMouseLeave={handleStackLeave}
          className="mt-4 flex items-center"
        >
          <div className="flex items-center -space-x-2.5">
            {visibleSuppliers.length === 0 ? (
              <button
                type="button"
                onClick={onInspectSuppliers}
                className="rounded-full bg-[#E7F4ED] px-3.5 py-2 text-[12px] font-medium text-[#0D7A47] hover:bg-[#d7eee2] transition-colors cursor-pointer"
              >
                + Add Supplier
              </button>
            ) : (
              <>
                {visibleSuppliers.map((supplier) => (
                  <button
                    key={supplier.id}
                    type="button"
                    onMouseEnter={() => setHoveredSupplierId(supplier.id)}
                    title={`${supplier.name} (${supplier.category})`}
                    className={`gsap-avatar relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${supplier.bgGradient} text-[11.5px] font-bold ring-2 ring-white shadow-xs transition-transform duration-200 hover:-translate-y-1.5 hover:z-20 cursor-pointer`}
                    style={{ color: supplier.accentColor }}
                  >
                    {supplier.initials}
                  </button>
                ))}
                {extraCount > 0 && (
                  <button
                    type="button"
                    onClick={onInspectSuppliers}
                    title="Open Suppliers directory"
                    className="gsap-avatar relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-[#0D7A47] text-[12px] font-bold text-white ring-2 ring-white shadow-xs transition-transform duration-200 hover:scale-105 cursor-pointer"
                  >
                    +{extraCount}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
