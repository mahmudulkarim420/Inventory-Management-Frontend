"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { Wifi } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { CardExpandButton } from "@/components/ui/CardExpandButton";

interface StockValuationCardProps {
  totalValuation: number;
  availableUnits: number;
  newUnits: number;
  usedUnits: number;
  hideValuation?: boolean;
  onInspect?: () => void;
}

export function StockValuationCard({
  totalValuation,
  availableUnits,
  newUnits,
  usedUnits,
  hideValuation = false,
  onInspect,
}: StockValuationCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const sweepRef = useRef<HTMLDivElement>(null);

  // Subtle ambient diagonal shimmer sweep across the emerald card
  useEffect(() => {
    if (!sweepRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        sweepRef.current,
        { xPercent: -140, opacity: 0 },
        {
          xPercent: 240,
          opacity: 0.35,
          duration: 1.6,
          delay: 0.7,
          repeat: -1,
          repeatDelay: 5.5,
          ease: "power2.inOut",
        }
      );
    });
    return () => ctx.revert();
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rotateY = (x / rect.width - 0.5) * 7;
    const rotateX = (0.5 - y / rect.height) * 7;

    gsap.to(el, {
      rotateX,
      rotateY,
      transformPerspective: 700,
      duration: 0.32,
      ease: "power2.out",
    });

    if (sheenRef.current) {
      gsap.to(sheenRef.current, {
        x: x - rect.width / 2,
        y: y - rect.height / 2,
        opacity: 0.3,
        duration: 0.32,
        ease: "power2.out",
      });
    }
  };

  const handleMouseLeave = () => {
    if (!cardRef.current) return;
    gsap.to(cardRef.current, {
      rotateX: 0,
      rotateY: 0,
      duration: 0.5,
      ease: "power3.out",
    });
    if (sheenRef.current) {
      gsap.to(sheenRef.current, {
        opacity: 0,
        duration: 0.4,
      });
    }
  };

  return (
    <div className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4 transition-shadow duration-300 hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15.5px] font-semibold text-zinc-900 leading-tight">
            {hideValuation ? "Available Stock Units" : "Stock Valuation"}
          </h2>
          <p className="mt-0.5 text-[12px] text-zinc-400">
            {hideValuation ? "Serialized units in shop" : "Available inventory cost"}
          </p>
        </div>
        <CardExpandButton
          label="Inspect serialized inventory"
          onClick={onInspect}
        />
      </div>

      {/* Emerald Hero Warehouse Card */}
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#0A7843] via-[#0D8149] to-[#086336] p-5 text-white shadow-[0_10px_24px_rgba(13,122,71,0.24)] will-change-transform"
      >
        {/* Subtle ambient curved shapes, shimmer sweep & cursor sheen */}
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute -left-8 -bottom-12 h-32 w-32 rounded-full bg-emerald-300/[0.08]" />
        <div
          ref={sweepRef}
          className="pointer-events-none absolute inset-y-0 left-0 w-24 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0"
        />
        <div
          ref={sheenRef}
          className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/30 blur-2xl opacity-0"
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-bold tracking-[0.06em] uppercase">
              INVENTORY
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium tracking-wide text-emerald-50">
              NEW · USED
            </span>
          </div>
          <Wifi className="h-4 w-4 rotate-90 text-white/80" strokeWidth={2} />
        </div>

        <div className="relative z-10 mt-5">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            {hideValuation ? "Ready for Sale" : "Available Stock Value"}
          </p>
          <div className="mt-1 text-[27px] sm:text-[29px] font-bold tracking-tight leading-none">
            {hideValuation ? (
              <AnimatedNumber
                value={availableUnits}
                suffix=" Units"
                duration={1.0}
              />
            ) : (
              <AnimatedNumber
                value={totalValuation}
                decimals={2}
                prefix="৳ "
                duration={1.15}
              />
            )}
          </div>
        </div>

        <div className="relative z-10 mt-6 flex items-center justify-between text-[11.5px] font-medium text-emerald-100/85">
          <span className="tracking-wider tabular-nums">
            {availableUnits.toLocaleString("en-US")} Units
          </span>
          <span className="tabular-nums">
            NEW {newUnits} · USED {usedUnits}
          </span>
        </div>
      </div>
    </div>
  );
}
