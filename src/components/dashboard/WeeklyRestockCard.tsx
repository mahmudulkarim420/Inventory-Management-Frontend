"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";

interface WeeklyRestockCardProps {
  label?: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  badgeText: string;
  secondaryText?: string;
}

export function WeeklyRestockCard({
  label = "Sales Collected",
  value,
  prefix = "৳",
  suffix = "",
  decimals = 2,
  badgeText,
  secondaryText,
}: WeeklyRestockCardProps) {
  const badgeRef = useRef<HTMLSpanElement>(null);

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
          duration: 0.45,
          delay: 0.2,
          ease: "back.out(2)",
        }
      );
    });
    return () => ctx.revert();
  }, [value, badgeText]);

  return (
    <div className="gsap-bento-card bento-card px-5 py-4 flex flex-col justify-between gap-2.5 transition-shadow duration-300 hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)]">
      <p className="text-[12.5px] font-medium text-zinc-500">{label}</p>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[24px] font-bold tracking-tight text-zinc-900 leading-none">
          <AnimatedNumber
            value={value}
            prefix={prefix}
            decimals={decimals}
            mutedDecimals={decimals > 0}
            duration={1.0}
          />
          {suffix && (
            <span className="ml-1 text-[15px] font-semibold text-zinc-700">
              {suffix}
            </span>
          )}
        </div>
        <span
          ref={badgeRef}
          className="inline-flex shrink-0 items-center rounded-full bg-[#109255] px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs"
        >
          {badgeText}
        </span>
      </div>
      {secondaryText && (
        <p className="text-[11px] font-medium text-zinc-500 tabular-nums">
          {secondaryText}
        </p>
      )}
    </div>
  );
}
