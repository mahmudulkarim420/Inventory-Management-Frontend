"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ArrowUpRight } from "lucide-react";

interface CardExpandButtonProps {
  label?: string;
  onClick?: () => void;
}

export function CardExpandButton({
  label = "View details",
  onClick,
}: CardExpandButtonProps) {
  const iconRef = useRef<SVGSVGElement>(null);

  const handleEnter = () => {
    if (!iconRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.to(iconRef.current, {
      x: 1.8,
      y: -1.8,
      duration: 0.22,
      ease: "power2.out",
    });
  };

  const handleLeave = () => {
    if (!iconRef.current) return;
    gsap.to(iconRef.current, {
      x: 0,
      y: 0,
      duration: 0.25,
      ease: "power2.out",
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F7F9] text-zinc-600 transition-all duration-200 hover:bg-[#E7F4ED] hover:text-[#0D7A47] hover:scale-105 active:scale-95 cursor-pointer"
    >
      <ArrowUpRight ref={iconRef} className="h-4 w-4" strokeWidth={1.85} />
    </button>
  );
}
