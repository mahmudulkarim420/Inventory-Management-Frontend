"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  Package,
  Printer,
  Receipt,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { FormCardSkeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { SaleInvoice, saleService } from "@/services/backend";

function SaleDetailContent() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [sale, setSale] = useState<SaleInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  useEffect(() => {
    if (!id) return;
    let active = true;
    saleService
      .getById(id)
      .then((res) => {
        if (!active) return;
        setSale(res.data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Failed to load sale invoice details.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <AppShell
      title="Sale"
      titleMuted="Invoice"
      subtitle={
        sale
          ? `Invoice ${sale.invoiceNumber} · Items, margins & payment summary`
          : "Invoice lookup & payment summary"
      }
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/inventory"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Stock Inventory</span>
          </Link>
          <Link
            href="/sales"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Receipt className="h-3.5 w-3.5" />
            <span>All Sales</span>
          </Link>
          {sale && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          )}
        </div>
      }
    >
      {error && (
        <BackendNotice message={error.msg} isAuthError={error.auth} />
      )}

      <div className="gsap-bento-card bento-card p-5 sm:p-6 max-w-4xl space-y-6">
        {loading ? (
          <FormCardSkeleton />
        ) : !sale ? (
          <p className="py-10 text-center text-sm text-zinc-400">
            Sale invoice not found.
          </p>
        ) : (
          <>
            {/* Invoice Header Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="rounded-2xl bg-[#F8F9FA] p-4">
                <p className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Invoice</span>
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-zinc-900">
                  {sale.invoiceNumber}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  <span>{new Date(sale.saleDate).toLocaleDateString()}</span>
                </p>
              </div>

              <div className="rounded-2xl bg-[#F8F9FA] p-4">
                <p className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Customer</span>
                </p>
                <p className="mt-1 text-sm font-semibold text-zinc-900">
                  {sale.customer?.name || sale.customerId}
                </p>
                {sale.customer?.phone && (
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {sale.customer.phone}
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-[#F4FBF7] p-4 border border-emerald-200/70">
                <p className="text-[11px] font-medium text-[#0D7A47]">
                  Total / Paid / Due
                </p>
                <p className="mt-1 text-base font-bold text-zinc-900 tabular-nums">
                  ৳{Number(sale.totalAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </p>
                <p className="mt-0.5 text-xs tabular-nums">
                  <span className="text-[#0D7A47] font-semibold">
                    Paid ৳{Number(sale.paidAmount).toFixed(2)}
                  </span>{" "}
                  ·{" "}
                  <span className="text-amber-600 font-semibold">
                    Due ৳{Number(sale.dueAmount).toFixed(2)}
                  </span>
                </p>
              </div>
            </div>

            {/* Sold Items */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[#0D7A47]" />
                <h2 className="text-sm font-semibold text-zinc-900">
                  Sold Items ({sale.items?.length ?? 0})
                </h2>
              </div>

              <div className="space-y-2">
                {(sale.items || []).map((item) => {
                  const unit = item.inventoryItem;
                  const qty = Number(item.quantity ?? 1);
                  const unitLabel =
                    item.unit || unit?.unit || unit?.product?.unit || "PCS";
                  const unitPrice = Number(item.salePrice || 0);
                  const unitCost = Number(
                    item.unitCost ?? unit?.purchasePrice ?? 0
                  );
                  const lineTotal = unitPrice * qty;
                  const estMargin = (unitPrice - unitCost) * qty;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl bg-[#F8F9FA] p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-zinc-900 text-[13px]">
                          {unit?.product?.name || "Inventory Item"}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                          {unit?.condition || "NEW"} · Unit Cost ৳
                          {unitCost.toFixed(2)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                            estMargin >= 0
                              ? "bg-[#E7F4ED] text-[#0D7A47]"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          Est. Margin: {estMargin >= 0 ? "+" : ""}৳
                          {estMargin.toFixed(2)}
                        </span>
                        <div className="text-right tabular-nums">
                          <span className="font-semibold text-zinc-900 text-[13px] block">
                            ৳
                            {lineTotal.toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          <span className="text-[10.5px] text-zinc-500 block">
                            {qty} {unitLabel} × ৳{unitPrice.toFixed(2)} = ৳
                            {lineTotal.toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payments History */}
            {sale.payments && sale.payments.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#0D7A47]" />
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Payments Recorded ({sale.payments.length})
                  </h2>
                </div>
                <div className="space-y-2">
                  {sale.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-zinc-600">
                        {pay.paymentMethod} ·{" "}
                        {new Date(pay.paymentDate).toLocaleDateString()}
                      </span>
                      <span className="font-semibold text-[#0D7A47] tabular-nums">
                        +৳{Number(pay.amount).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function SaleDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F6F8]" />}>
      <SaleDetailContent />
    </Suspense>
  );
}
