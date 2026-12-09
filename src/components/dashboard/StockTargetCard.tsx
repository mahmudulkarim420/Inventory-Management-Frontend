"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ArrowDown, ArrowUp } from "lucide-react";
import { StockFlowDirection, StockFlowPoint } from "@/types/inventory";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { CardExpandButton } from "@/components/ui/CardExpandButton";

interface StockTargetCardProps {
  inboundBalance: number;
  outboundBalance: number;
  inboundSeries: StockFlowPoint[];
  outboundSeries: StockFlowPoint[];
  isStaff?: boolean;
  onInspect?: () => void;
}

function buildSmoothPaths(points: StockFlowPoint[], width: number, height: number) {
  const padTop = 10;
  const padBottom = 8;
  const usableH = height - padTop - padBottom;
  const values = points.map((p) => p.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const coords = points.map((pt, i) => {
    const x = (i / Math.max(1, points.length - 1)) * width;
    const norm = (pt.value - minVal) / span;
    const y = padTop + (1 - norm) * usableH;
    return { x, y, label: pt.label, value: pt.value };
  });

  if (coords.length === 0) {
    return { linePath: "", areaPath: "", coords: [] };
  }

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const curr = coords[i];
    const next = coords[i + 1];
    const ctrlX = ((curr.x + next.x) / 2).toFixed(2);
    d += ` C ${ctrlX} ${curr.y.toFixed(2)}, ${ctrlX} ${next.y.toFixed(2)}, ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
  }

  const areaPath = `${d} L ${width} ${height} L 0 ${height} Z`;
  return { linePath: d, areaPath, coords };
}

export function StockTargetCard({
  inboundBalance,
  outboundBalance,
  inboundSeries,
  outboundSeries,
  isStaff = false,
  onInspect,
}: StockTargetCardProps) {
  const [direction, setDirection] = useState<StockFlowDirection>("inbound");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const pathRef = useRef<SVGPathElement>(null);
  const areaRef = useRef<SVGPathElement>(null);
  const togglePillRef = useRef<HTMLSpanElement>(null);
  const toggleRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const gradId = useId().replace(/:/g, "");

  const activeBalance =
    direction === "inbound" ? inboundBalance : outboundBalance;
  const activeSeries =
    direction === "inbound" ? inboundSeries : outboundSeries;

  const SVG_W = 280;
  const SVG_H = 108;

  const { linePath, areaPath, coords } = useMemo(
    () => buildSmoothPaths(activeSeries, SVG_W, SVG_H),
    [activeSeries]
  );

  // GSAP sliding pill for Inbound / Outbound toggle (batched via rAF to avoid forced reflows)
  useLayoutEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const activeBtn = toggleRefs.current[direction];
      const pill = togglePillRef.current;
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
  }, [direction]);

  // GSAP stroke draw-in & gradient fade whenever direction or series changes
  useEffect(() => {
    const pathEl = pathRef.current;
    const areaEl = areaRef.current;
    if (!pathEl || !areaEl) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      pathEl.style.strokeDasharray = "none";
      pathEl.style.strokeDashoffset = "0";
      return;
    }

    let ctx: gsap.Context | null = null;
    const rafId = requestAnimationFrame(() => {
      const length = pathEl.getTotalLength();
      ctx = gsap.context(() => {
        gsap.set(pathEl, {
          strokeDasharray: length,
          strokeDashoffset: length,
        });
        gsap.to(pathEl, {
          strokeDashoffset: 0,
          duration: 0.85,
          ease: "power2.out",
        });
        gsap.fromTo(
          areaEl,
          { opacity: 0.4 },
          { opacity: 1, duration: 0.75, ease: "power2.out" }
        );
      });
    });

    return () => {
      cancelAnimationFrame(rafId);
      ctx?.revert();
    };
  }, [linePath]);

  const hoveredPoint = hoverIdx !== null ? coords[hoverIdx] : null;

  return (
    <div className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-3 transition-shadow duration-300 hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15.5px] font-semibold text-zinc-900 leading-tight">
            {isStaff ? "Sales Overview" : "Sales & Purchases"}
          </h2>
          <p className="mt-0.5 text-[12px] text-zinc-400">
            {isStaff ? "Billed vs collected revenue" : "Revenue vs purchase cost"}
          </p>
        </div>
        <CardExpandButton
          label={isStaff ? "View sales invoices" : "Inspect profit and loss analytics"}
          onClick={onInspect}
        />
      </div>

      {/* Centered Balance Metric */}
      <div className="mt-1 text-center">
        <p className="text-[11.5px] font-medium text-zinc-400">
          {direction === "inbound"
            ? isStaff
              ? "Total Billed Sales"
              : "Total Sales Revenue"
            : isStaff
            ? "Collected Payments"
            : "Total Purchase Cost"}
        </p>
        <div className="mt-0.5 text-[27px] font-bold tracking-tight text-zinc-900 leading-tight">
          <AnimatedNumber
            value={activeBalance}
            decimals={2}
            prefix="৳"
            mutedDecimals
            mutedDecimalClassName="text-zinc-400 font-semibold"
            duration={0.95}
          />
        </div>
      </div>

      {/* Wavy Area Spline Chart */}
      <div className="relative mt-1">
        {hoveredPoint && (
          <div className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm z-10 tabular-nums whitespace-nowrap">
            {hoveredPoint.label}: ৳
            {hoveredPoint.value.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        )}
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="h-[104px] w-full overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D7A47" stopOpacity="0.24" />
              <stop offset="75%" stopColor="#0D7A47" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#0D7A47" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <path ref={areaRef} d={areaPath} fill={`url(#${gradId})`} />
          <path
            ref={pathRef}
            d={linePath}
            fill="none"
            stroke="#0D7A47"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interactive Scrubber Targets */}
          {coords.map((pt, idx) => (
            <g key={pt.label}>
              {hoverIdx === idx && (
                <>
                  <line
                    x1={pt.x}
                    y1={pt.y}
                    x2={pt.x}
                    y2={SVG_H}
                    stroke="#0D7A47"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.45"
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#ffffff"
                    stroke="#0D7A47"
                    strokeWidth="2.5"
                  />
                </>
              )}
              <rect
                x={pt.x - SVG_W / coords.length / 2}
                y={0}
                width={SVG_W / coords.length}
                height={SVG_H}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          ))}
        </svg>
      </div>

      {/* Bottom Dual Action Bar with Sliding GSAP Pill */}
      <div className="relative grid grid-cols-2 gap-1.5 rounded-full bg-[#F5F6F8] p-1 border border-zinc-200/50">
        <span
          ref={togglePillRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1 top-1 bottom-1 rounded-full bg-[#0D7A47] shadow-[0_3px_10px_rgba(13,122,71,0.25)]"
          style={{ width: "48%" }}
        />
        <button
          ref={(el) => {
            toggleRefs.current["inbound"] = el;
          }}
          type="button"
          onClick={() => setDirection("inbound")}
          className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-medium transition-colors duration-200 cursor-pointer ${
            direction === "inbound"
              ? "text-white"
              : "text-zinc-600 hover:text-zinc-900"
          }`}
        >
          <span>{isStaff ? "Billed" : "Sales"}</span>
          <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
        </button>

        <button
          ref={(el) => {
            toggleRefs.current["outbound"] = el;
          }}
          type="button"
          onClick={() => setDirection("outbound")}
          className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-2 text-[12.5px] font-medium transition-colors duration-200 cursor-pointer ${
            direction === "outbound"
              ? "text-white"
              : "text-zinc-700 hover:text-zinc-900"
          }`}
        >
          <span>{isStaff ? "Collected" : "Purchases"}</span>
          <ArrowDown className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
