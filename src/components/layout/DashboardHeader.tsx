"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Calendar, ChevronDown, Plus, Check } from "lucide-react";
import { DateRangePresetId } from "@/types/inventory";

export const DASHBOARD_PERIOD_LABELS: Record<DateRangePresetId, string> = {
  all: "All Time",
  "last-30": "Last 30 Days",
  "this-month": "This Month",
  "this-year": "This Year",
};

interface DashboardHeaderProps {
  userName?: string;
  isLiveBackend?: boolean;
  selectedRange: DateRangePresetId;
  onChangeRange: (range: DateRangePresetId) => void;
  onOpenAddModal: () => void;
}

const PRESET_ORDER: DateRangePresetId[] = [
  "all",
  "last-30",
  "this-month",
  "this-year",
];

export function DashboardHeader({
  userName = "Owner",
  isLiveBackend = false,
  selectedRange,
  onChangeRange,
  onOpenAddModal,
}: DashboardHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const plusIconRef = useRef<SVGSVGElement>(null);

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

  const handleAddHover = (enter: boolean) => {
    if (!plusIconRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.to(plusIconRef.current, {
      rotate: enter ? 90 : 0,
      duration: 0.28,
      ease: "power2.out",
    });
  };

  return (
    <div className="gsap-header relative z-20 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-[24px] sm:text-[31px] font-medium tracking-[-0.02em] text-zinc-900">
          Welcome Back,{" "}
          <span className="font-normal text-zinc-400">{userName}</span>
        </h1>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            isLiveBackend
              ? "bg-[#E7F4ED] text-[#0D7A47]"
              : "bg-zinc-200/70 text-zinc-600"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isLiveBackend ? "bg-[#0D7A47]" : "bg-zinc-400"
            }`}
          />
          {isLiveBackend ? "Live API" : "Connecting"}
        </span>
      </div>

      <div className="flex flex-nowrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
        {/* Date Range Pill */}
        <div className="relative min-w-0 flex-1 sm:flex-initial">
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-1.5 sm:gap-2.5 rounded-full bg-white px-3 py-2 sm:px-4 sm:py-2.5 text-[11.5px] sm:text-[13px] font-medium text-zinc-700 border border-zinc-200/80 shadow-[0_1px_6px_rgba(15,23,42,0.03)] transition-all duration-200 hover:bg-zinc-50 active:scale-[0.98] cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-zinc-500" strokeWidth={1.8} />
            <span className="truncate">{DASHBOARD_PERIOD_LABELS[selectedRange]}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform duration-200 ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div
              ref={dropdownRef}
              className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-[calc(100vw-2rem)] max-w-[290px] sm:w-72 rounded-2xl bg-white p-1.5 shadow-[0_14px_36px_rgba(15,23,42,0.12)] border border-zinc-200/80 z-40"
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

        {/* + Add New Item Pill */}
        <button
          type="button"
          onClick={onOpenAddModal}
          onMouseEnter={() => handleAddHover(true)}
          onMouseLeave={() => handleAddHover(false)}
          className="flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-full bg-white px-3 py-2 sm:px-4 sm:py-2.5 text-[11.5px] sm:text-[13px] font-medium text-zinc-800 border border-zinc-200/80 shadow-[0_1px_6px_rgba(15,23,42,0.03)] transition-all duration-200 hover:border-[#0D7A47]/40 hover:bg-[#F7FBF9] hover:text-[#0D7A47] active:scale-[0.98] whitespace-nowrap cursor-pointer"
        >
          <Plus ref={plusIconRef} className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2} />
          <span>Add New Item</span>
        </button>
      </div>
    </div>
  );
}
