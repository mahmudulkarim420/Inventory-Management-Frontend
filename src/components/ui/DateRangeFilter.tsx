"use client";

import { useMemo, useState } from "react";
import { Calendar, X } from "lucide-react";

export type DateRangePreset =
  | "all"
  | "today"
  | "week"
  | "month"
  | "last_month"
  | "custom";

export interface DateRangeValue {
  startDate: string;
  endDate: string;
}

const PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: "all", label: "All Time" },
  { id: "today", label: "Today" },
  { id: "week", label: "This Week" },
  { id: "month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "custom", label: "Custom" },
];

export function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getPresetDateRange(preset: DateRangePreset): DateRangeValue {
  const now = new Date();
  if (preset === "all") {
    return { startDate: "", endDate: "" };
  }
  if (preset === "today") {
    const today = formatLocalYmd(now);
    return { startDate: today, endDate: today };
  }
  if (preset === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return { startDate: formatLocalYmd(start), endDate: formatLocalYmd(now) };
  }
  if (preset === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: formatLocalYmd(start), endDate: formatLocalYmd(now) };
  }
  if (preset === "last_month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { startDate: formatLocalYmd(start), endDate: formatLocalYmd(end) };
  }
  return { startDate: "", endDate: "" };
}

export function toDateRangeBounds(
  startDate?: string,
  endDate?: string
): { startIso?: string; endIso?: string } {
  return {
    startIso: startDate
      ? new Date(`${startDate}T00:00:00.000Z`).toISOString()
      : undefined,
    endIso: endDate
      ? new Date(`${endDate}T23:59:59.999Z`).toISOString()
      : undefined,
  };
}

function detectPreset(value: DateRangeValue): DateRangePreset {
  if (!value.startDate && !value.endDate) return "all";
  for (const p of ["today", "week", "month", "last_month"] as const) {
    const range = getPresetDateRange(p);
    if (
      range.startDate === value.startDate &&
      range.endDate === value.endDate
    ) {
      return p;
    }
  }
  return "custom";
}

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  className?: string;
}

export function DateRangeFilter({
  value,
  onChange,
  className = "",
}: DateRangeFilterProps) {
  const [customExpanded, setCustomExpanded] = useState(false);

  const activePreset = useMemo(() => {
    const detected = detectPreset(value);
    if (customExpanded && detected === "all") return "custom";
    return detected;
  }, [value, customExpanded]);

  const showCustomInputs =
    activePreset === "custom" || Boolean(value.startDate || value.endDate);

  const handlePresetClick = (preset: DateRangePreset) => {
    if (preset === "custom") {
      setCustomExpanded(true);
      if (!value.startDate && !value.endDate) {
        onChange(getPresetDateRange("today"));
      }
      return;
    }
    setCustomExpanded(false);
    onChange(getPresetDateRange(preset));
  };

  const handleClear = () => {
    setCustomExpanded(false);
    onChange({ startDate: "", endDate: "" });
  };

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {/* Mobile Compact Preset Dropdown (< sm) */}
      <div className="sm:hidden flex items-center gap-1.5">
        <div className="relative inline-flex items-center">
          <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#0D7A47]" />
          <select
            value={activePreset}
            onChange={(e) =>
              handlePresetClick(e.target.value as DateRangePreset)
            }
            aria-label="Date range preset"
            className="rounded-full border border-zinc-200/80 bg-[#F5F6F8] pl-7 pr-3 py-1.5 text-[11px] font-medium text-zinc-700 outline-none focus:border-[#0D7A47]"
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {(value.startDate || value.endDate) && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear date range"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Desktop Preset Pills (sm+) */}
      <div className="hidden sm:inline-flex flex-wrap items-center gap-1 rounded-full bg-[#F5F6F8] p-1 border border-zinc-200/70">
        {PRESETS.map((p) => {
          const isActive = activePreset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePresetClick(p.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? "bg-[#0D7A47] text-white shadow-2xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Custom From / To Date Pickers + Clear Button */}
      {showCustomInputs && (
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white px-2.5 py-1 text-[11px] text-zinc-500">
            <span>From</span>
            <input
              type="date"
              value={value.startDate}
              onChange={(e) => {
                setCustomExpanded(true);
                onChange({ ...value, startDate: e.target.value });
              }}
              aria-label="From date"
              className="bg-transparent text-zinc-800 font-medium outline-none"
            />
          </label>
          <label className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white px-2.5 py-1 text-[11px] text-zinc-500">
            <span>To</span>
            <input
              type="date"
              value={value.endDate}
              onChange={(e) => {
                setCustomExpanded(true);
                onChange({ ...value, endDate: e.target.value });
              }}
              aria-label="To date"
              className="bg-transparent text-zinc-800 font-medium outline-none"
            />
          </label>
          {(value.startDate || value.endDate) && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear date range"
              title="Clear date range"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
