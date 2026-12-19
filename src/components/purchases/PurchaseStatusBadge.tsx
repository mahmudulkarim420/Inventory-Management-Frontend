"use client";

import { PurchasePaymentStatus } from "@/services/backend";

export function PurchaseStatusBadge({
  status,
}: {
  status?: PurchasePaymentStatus | string | null;
}) {
  const normalized = (status || "UNPAID").toUpperCase() as PurchasePaymentStatus;

  const classes =
    normalized === "PAID"
      ? "bg-[#E7F4ED] text-[#0D7A47] border-[#0D7A47]/20"
      : normalized === "PARTIAL"
        ? "bg-amber-50 text-amber-700 border-amber-200/80"
        : "bg-red-50 text-red-600 border-red-200/80";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${classes}`}
    >
      {normalized}
    </span>
  );
}
