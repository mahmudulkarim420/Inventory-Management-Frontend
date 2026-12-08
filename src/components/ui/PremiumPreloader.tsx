"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

interface PremiumPreloaderProps {
  label?: string;
}

export function PremiumPreloader({
  label = "Syncing inventory workspace...",
}: PremiumPreloaderProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.from(".gsap-preloader-core", {
        scale: 0.86,
        opacity: 0,
        duration: 0.45,
        ease: "back.out(1.7)",
      });

      gsap.to(".gsap-preloader-ring-outer", {
        rotation: 360,
        duration: 3.2,
        repeat: -1,
        ease: "none",
      });

      gsap.to(".gsap-preloader-ring-inner", {
        rotation: -360,
        duration: 2.2,
        repeat: -1,
        ease: "none",
      });

      gsap.to(".gsap-preloader-pulse", {
        scale: 1.18,
        opacity: 0.35,
        duration: 1.1,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      gsap.fromTo(
        ".gsap-preloader-bar",
        { scaleX: 0.08, transformOrigin: "left center" },
        {
          scaleX: 0.92,
          duration: 1.35,
          repeat: -1,
          yoyo: true,
          ease: "power2.inOut",
        }
      );
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F5F6F8] px-4 select-none"
    >
      {/* Subtle ambient emerald radial glow */}
      <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-[#0D7A47]/10 blur-3xl" />

      <div className="gsap-preloader-core relative flex flex-col items-center">
        {/* Orbital Rings + Stockora Brand Emblem */}
        <div className="relative flex h-24 w-24 items-center justify-center">
          <div className="gsap-preloader-pulse absolute inset-0 rounded-full bg-[#0D7A47]/15" />

          <svg
            viewBox="0 0 100 100"
            className="gsap-preloader-ring-outer absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="#0D7A47"
              strokeOpacity="0.18"
              strokeWidth="2"
            />
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="#0D7A47"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="72 220"
            />
          </svg>

          <svg
            viewBox="0 0 100 100"
            className="gsap-preloader-ring-inner absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)]"
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke="#109255"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="45 240"
            />
          </svg>

          {/* Center Stockora Mark */}
          <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0D8149] to-[#086336] text-white shadow-[0_8px_22px_rgba(13,122,71,0.3)]">
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3a9 9 0 1 0 6.36 15.36" />
              <path d="M15 15l4.5 4.5" />
              <rect x="9" y="9" width="6" height="6" rx="1.2" />
            </svg>
          </div>
        </div>

        {/* Brand Wordmark & Progress */}
        <p className="mt-4 text-[18px] font-bold tracking-tight text-zinc-900">
          Stockora
        </p>

        <div className="mt-3 h-1 w-40 overflow-hidden rounded-full bg-zinc-200/80">
          <div className="gsap-preloader-bar h-full w-full rounded-full bg-gradient-to-r from-[#0D7A47] to-[#22C55E]" />
        </div>

        <p className="mt-2.5 text-[12px] font-medium text-zinc-400">{label}</p>
      </div>
    </div>
  );
}
