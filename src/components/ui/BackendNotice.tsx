"use client";

import Link from "next/link";
import { AlertCircle, RefreshCw, LogIn } from "lucide-react";

interface BackendNoticeProps {
  message: string;
  isAuthError?: boolean;
  onRetry?: () => void;
}

export function BackendNotice({
  message,
  isAuthError,
  onRetry,
}: BackendNoticeProps) {
  return (
    <div className="gsap-bento-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-amber-200/80 bg-amber-50/70 px-5 py-3.5 text-[13px] text-amber-900">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>{message}</span>
      </div>
      <div className="flex items-center gap-2">
        {isAuthError && (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#096138] transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </Link>
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-medium text-zinc-700 border border-zinc-200 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        )}
      </div>
    </div>
  );
}
