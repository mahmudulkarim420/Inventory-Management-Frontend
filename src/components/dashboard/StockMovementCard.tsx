"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Boxes } from "lucide-react";
import { MonthlyBarDatum, MovementGranularity } from "@/types/inventory";
import { CardExpandButton } from "@/components/ui/CardExpandButton";

interface StockMovementCardProps {
  monthlyData: MonthlyBarDatum[];
  annualData: MonthlyBarDatum[];
  onInspect?: () => void;
}

const ACTIVE_BAR_STRIPES =
  "repeating-linear-gradient(-45deg, #0D7A47 0px, #0D7A47 5px, #086338 5px, #086338 9px)";
const MUTED_BAR_STRIPES =
  "repeating-linear-gradient(-45deg, #92C1A9 0px, #92C1A9 5px, #7DB296 5px, #7DB296 9px)";

export function StockMovementCard({
  monthlyData,
  annualData,
  onInspect,
}: StockMovementCardProps) {
  const [granularity, setGranularity] =
    useState<MovementGranularity>("Monthly");
  const activeData = granularity === "Monthly" ? monthlyData : annualData;

  const maxScale = activeData[0]?.maxScale ?? 10;
  const yTicks = [5, 4, 3, 2, 1, 0].map((step) => {
    const val = Math.round((maxScale * step) / 5);
    return val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : String(val);
  });

  const highlightedIdx = activeData.findIndex((d) => d.highlighted);
  const defaultIdx =
    highlightedIdx >= 0 ? highlightedIdx : Math.max(0, activeData.length - 1);
  const [hoveredOrClickedIdx, setHoveredOrClickedIdx] = useState<number | null>(
    null
  );
  const selectedIdx = hoveredOrClickedIdx ?? defaultIdx;

  const chartRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const toggleBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Smooth GSAP sliding pill for Monthly / Annually toggle (batched via rAF to avoid forced reflows)
  useLayoutEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const activeBtn = toggleBtnRefs.current[granularity];
      const pill = pillRef.current;
      if (!activeBtn || !pill) return;

      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      const targetX = activeBtn.offsetLeft - 4;
      const targetW = activeBtn.offsetWidth;
      gsap.to(pill, {
        x: targetX,
        width: targetW,
        duration: prefersReduced ? 0 : 0.34,
        ease: "power3.out",
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [granularity]);

  // GSAP bar grow animation when granularity or data changes
  useEffect(() => {
    if (!chartRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const bars = gsap.utils.toArray<HTMLElement>(".gsap-rect-bar");
      gsap.fromTo(
        bars,
        { scaleY: 0.1, opacity: 0.4 },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.72,
          stagger: 0.06,
          ease: "power3.out",
          transformOrigin: "bottom center",
        }
      );
    }, chartRef);

    return () => ctx.revert();
  }, [granularity, activeData]);

  // Smooth tooltip & dot pop whenever selectedIdx changes
  useEffect(() => {
    if (!chartRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".gsap-bar-tooltip",
        { scale: 0.76, opacity: 0, y: 6 },
        {
          scale: 1,
          opacity: 1,
          y: 0,
          duration: 0.34,
          ease: "back.out(2)",
        }
      );
      gsap.fromTo(
        ".gsap-bar-dot",
        { scale: 0.5 },
        { scale: 1, duration: 0.3, ease: "back.out(2.4)" }
      );
    }, chartRef);

    return () => ctx.revert();
  }, [selectedIdx, granularity]);

  return (
    <div className="gsap-bento-card bento-card p-5 sm:p-6 flex flex-col justify-between h-full transition-shadow duration-300 hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200/80 bg-[#FAFBFB] text-zinc-700">
            <Boxes className="h-[17px] w-[17px]" strokeWidth={1.8} />
          </span>
          <h2 className="text-[15.5px] font-semibold text-zinc-900">
            Stock Movement
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex items-center rounded-full bg-[#F5F6F8] p-1 border border-zinc-200/50">
            <span
              ref={pillRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-1 top-1 bottom-1 rounded-full bg-[#0D7A47] shadow-xs"
              style={{ width: 78 }}
            />
            {(["Monthly", "Annually"] as MovementGranularity[]).map((mode) => {
              const isSelected = granularity === mode;
              return (
                <button
                  key={mode}
                  ref={(el) => {
                    toggleBtnRefs.current[mode] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setGranularity(mode);
                    setHoveredOrClickedIdx(null);
                  }}
                  className={`relative z-10 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors duration-200 cursor-pointer ${
                    isSelected
                      ? "text-white"
                      : "text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
          <CardExpandButton
            label="Inspect stock movement report"
            onClick={onInspect}
          />
        </div>
      </div>

      {/* React Rectangular Bar Chart */}
      <div
        ref={chartRef}
        className="relative mt-6 pt-8 pb-1 flex-1 flex flex-col justify-end"
      >
        <div className="relative flex h-[195px] sm:h-[230px] items-end gap-2 sm:gap-4">
          {/* Y-Axis Labels */}
          <div className="flex h-full flex-col justify-between pr-2 text-[11px] font-medium text-zinc-400 select-none pb-7">
            {yTicks.map((tick, idx) => (
              <span key={`${tick}-${idx}`} className="leading-none tabular-nums">
                {tick}
              </span>
            ))}
          </div>

          {/* Chart Plot Area */}
          <div className="relative flex-1 h-full flex flex-col justify-end">
            {/* Horizontal Dashed Gridlines */}
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between">
              {[0, 1, 2, 3, 4, 5].map((line) => (
                <div
                  key={line}
                  className="w-full border-b border-dashed border-zinc-200/80"
                />
              ))}
            </div>

            {/* Rectangular Bars Row */}
            <div
              className="relative z-10 grid gap-2 sm:gap-4 h-full items-end pt-2"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, activeData.length)}, minmax(0, 1fr))`,
              }}
            >
              {activeData.map((datum, idx) => {
                const isActive = idx === selectedIdx;
                const heightPercent = Math.max(
                  18,
                  Math.min(100, Math.round((datum.units / datum.maxScale) * 100))
                );

                return (
                  <div
                    key={datum.label}
                    className="flex h-full flex-col items-center justify-end gap-2.5"
                  >
                    <div className="relative flex w-full flex-1 items-end justify-center">
                      <button
                        type="button"
                        onClick={() => setHoveredOrClickedIdx(idx)}
                        onMouseEnter={() => setHoveredOrClickedIdx(idx)}
                        aria-label={`${datum.label}: ${datum.units} units (${datum.deltaPercent})`}
                        style={{ height: `${heightPercent}%` }}
                        className="gsap-rect-bar group relative w-full max-w-[52px] focus:outline-none cursor-pointer"
                      >
                        <div
                          className={`h-full w-full rounded-t-[14px] rounded-b-[8px] transition-all duration-200 shadow-[inset_0_1px_1px_rgba(255,255,255,0.22)] ${
                            isActive
                              ? "scale-x-[1.03] shadow-[0_6px_18px_rgba(13,122,71,0.22)]"
                              : "hover:brightness-95"
                          }`}
                          style={{
                            backgroundImage: isActive
                              ? ACTIVE_BAR_STRIPES
                              : MUTED_BAR_STRIPES,
                          }}
                        />

                        {/* Peak Dot + Floating Delta Tooltip on Active Bar */}
                        {isActive && (
                          <>
                            <span className="gsap-bar-dot absolute -top-1.5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[2.5px] border-[#0D7A47] bg-white shadow-xs" />
                            <div className="gsap-bar-tooltip absolute -top-9 sm:-top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0D7A47] px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(13,122,71,0.28)]">
                              {datum.deltaPercent}
                              <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#0D7A47]" />
                            </div>
                          </>
                        )}
                      </button>
                    </div>

                    <span
                      className={`text-[11px] font-semibold tracking-wide transition-colors ${
                        isActive ? "text-zinc-900" : "text-zinc-400"
                      }`}
                    >
                      {datum.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
