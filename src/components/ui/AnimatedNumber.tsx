"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  mutedDecimals?: boolean;
  mutedDecimalClassName?: string;
  className?: string;
  duration?: number;
}

function splitFormatted(val: number, decimals: number) {
  const formatted = val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const dotIndex = formatted.lastIndexOf(".");
  if (decimals > 0 && dotIndex >= 0) {
    return {
      whole: formatted.slice(0, dotIndex),
      decimal: formatted.slice(dotIndex),
    };
  }
  return { whole: formatted, decimal: "" };
}

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  mutedDecimals = false,
  mutedDecimalClassName = "text-zinc-400",
  className = "",
  duration = 1.05,
}: AnimatedNumberProps) {
  const wholeRef = useRef<HTMLSpanElement>(null);
  const decimalRef = useRef<HTMLSpanElement>(null);
  const currentRef = useRef<{ val: number }>({ val: value * 0.45 });
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const applyDom = (num: number) => {
      const { whole, decimal } = splitFormatted(num, decimals);
      if (mutedDecimals && decimals > 0) {
        if (wholeRef.current) wholeRef.current.textContent = `${prefix}${whole}`;
        if (decimalRef.current) decimalRef.current.textContent = decimal;
      } else if (wholeRef.current) {
        wholeRef.current.textContent = `${prefix}${whole}${decimal}`;
      }
    };

    if (prefersReducedMotion || value === 0 || value === currentRef.current.val) {
      currentRef.current.val = value;
      applyDom(value);
      return;
    }

    if (!hasMountedRef.current) {
      currentRef.current.val = value * 0.45;
      hasMountedRef.current = true;
    }

    const tween = gsap.to(currentRef.current, {
      val: value,
      duration,
      ease: "power3.out",
      onUpdate: () => applyDom(currentRef.current.val),
      onComplete: () => applyDom(value),
    });

    return () => {
      tween.kill();
    };
  }, [value, decimals, prefix, mutedDecimals, duration]);

  const initial = splitFormatted(value, decimals);

  if (mutedDecimals && decimals > 0) {
    return (
      <span className={`tabular-nums ${className}`}>
        <span ref={wholeRef}>
          {prefix}
          {initial.whole}
        </span>
        <span ref={decimalRef} className={mutedDecimalClassName}>
          {initial.decimal}
        </span>
        {suffix}
      </span>
    );
  }

  return (
    <span className={`tabular-nums ${className}`}>
      <span ref={wholeRef}>
        {prefix}
        {initial.whole}
        {initial.decimal}
      </span>
      {suffix}
    </span>
  );
}
