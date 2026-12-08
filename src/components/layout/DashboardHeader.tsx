"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { Calendar, Check, ChevronDown, Plus, Truck } from "lucide-react";
import { DateRangePresetId } from "@/types/inventory";

export const DASHBOARD_PERIOD_LABELS: Record<DateRangePresetId, string> = {
  all: "All Time",
  "last-30": "Last 30 Days",
  "this-month": "This Month",
  "this-year": "This Year",
};

interface DashboardHeaderProps {
  userName?: string;
  selectedRange: DateRangePresetId;
  onChangeRange: (range: DateRangePresetId) => void;
}

const PRESET_ORDER: DateRangePresetId[] = [
  "all",
  "last-30",
  "this-month",
  "this-year",
];

export function DashboardHeader({
  userName = "Owner",
  selectedRange,
  onChangeRange,
}: DashboardHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dropdownOpen || !dropdownRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        dropdownRef.current,
        { opacity: 0, y: -8, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.24, ease: "power3.out" }
      );
      gsap.fromTo(
        ".gsap-range-option",
        { opacity: 0, x: -6 },
        {
          opacity: 1,
          x: 0,
          duration: 0.22,
          stagger: 0.04,
          delay: 0.05,
          ease: "power2.out",
        }
      );
    }, dropdownRef);
    return () => ctx.revert();
  }, [dropdownOpen]);

  return (
    <div className="gsap-header relative z-20 flex flex-row items-center justify-between gap-2.5 sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-[20px] sm:text-[31px] leading-tight font-medium tracking-[-0.02em] text-zinc-900">
          Welcome Back,{" "}
          <span className="font-normal text-zinc-400">{userName}</span>
        </h1>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2.5">
        {/* Date Range Control: Icon pill on mobile, labeled dropdown on sm+ */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-label={`Period: ${DASHBOARD_PERIOD_LABELS[selectedRange]}`}
            title={`Period: ${DASHBOARD_PERIOD_LABELS[selectedRange]}`}
            className={`relative flex h-8 w-8 sm:h-auto sm:w-auto items-center justify-center sm:justify-start sm:gap-2 rounded-full border shadow-[0_1px_6px_rgba(15,23,42,0.03)] transition-all duration-200 hover:bg-zinc-50 active:scale-[0.98] cursor-pointer sm:px-4 sm:py-2.5 text-[13px] font-medium ${
              selectedRange !== "all"
                ? "bg-[#E7F4ED] sm:bg-white border-[#0D7A47]/30 sm:border-zinc-200/80 text-[#0D7A47] sm:text-zinc-700"
                : "bg-white border-zinc-200/80 text-zinc-700"
            }`}
          >
            <Calendar
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0"
              strokeWidth={1.8}
            />
            {selectedRange !== "all" && (
              <span className="sm:hidden pointer-events-none absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0D7A47] ring-2 ring-white" />
            )}
            <span className="hidden sm:inline truncate">
              {DASHBOARD_PERIOD_LABELS[selectedRange]}
            </span>
            <ChevronDown
              className={`hidden sm:inline h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-200 ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div
              ref={dropdownRef}
              className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-[260px] sm:w-72 rounded-2xl bg-white p-1.5 shadow-[0_14px_36px_rgba(15,23,42,0.12)] border border-zinc-200/80 z-40"
            >
              {PRESET_ORDER.map((presetId) => {
                const label = DASHBOARD_PERIOD_LABELS[presetId];
                const isSelected = presetId === selectedRange;
                return (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => {
                      onChangeRange(presetId);
                      setDropdownOpen(false);
                    }}
                    className={`gsap-range-option flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#E7F4ED] font-semibold text-[#0D7A47]"
                        : "text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    <span>{label}</span>
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Direct Shop Actions */}
        <Link
          href="/purchases"
          aria-label="Record Purchase"
          title="Record Purchase"
          className="inline-flex h-8 w-8 sm:h-auto sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full bg-white sm:px-4 sm:py-2.5 text-[13px] font-medium text-zinc-800 border border-zinc-200/80 shadow-[0_1px_6px_rgba(15,23,42,0.03)] transition-all duration-200 hover:border-[#0D7A47]/40 hover:bg-[#F7FBF9] hover:text-[#0D7A47] whitespace-nowrap"
        >
          <Truck className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2} />
          <span className="hidden sm:inline">Record Purchase</span>
        </Link>

        <Link
          href="/sales"
          aria-label="New Sale"
          title="New Sale"
          className="inline-flex h-8 w-8 sm:h-auto sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#0D7A47] sm:px-4 sm:py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(13,122,71,0.25)] transition-all duration-200 hover:bg-[#096138] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.2} />
          <span className="hidden sm:inline">New Sale</span>
        </Link>
      </div>
    </div>
  );
}
