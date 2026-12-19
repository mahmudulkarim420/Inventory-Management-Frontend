"use client";

import Link from "next/link";
import { Plus, Truck } from "lucide-react";

interface DashboardHeaderProps {
  userName?: string;
}

export function DashboardHeader({
  userName = "Owner",
}: DashboardHeaderProps) {
  return (
    <div className="gsap-header relative z-20 flex flex-row items-center justify-between gap-2.5 sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-[20px] sm:text-[31px] leading-tight font-medium tracking-[-0.02em] text-zinc-900">
          Welcome Back,{" "}
          <span className="font-normal text-zinc-400">{userName}</span>
        </h1>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2.5">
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
