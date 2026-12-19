"use client";

import { Wallet } from "lucide-react";
import { PaymentMethod } from "@/services/backend";
import { getPurchasePaymentStatus } from "./PurchaseItemList";
import { PurchaseStatusBadge } from "./PurchaseStatusBadge";

const PURCHASE_PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "BANK",
  "BKASH",
  "NAGAD",
];

interface PurchasePaymentSectionProps {
  orderTotal: number;
  paidAmount: string;
  paymentMethod: PaymentMethod;
  onPaidAmountChange: (value: string) => void;
  onPaymentMethodChange: (method: PaymentMethod) => void;
}

export function PurchasePaymentSection({
  orderTotal,
  paidAmount,
  paymentMethod,
  onPaidAmountChange,
  onPaymentMethodChange,
}: PurchasePaymentSectionProps) {
  const rawPaid = Number(paidAmount);
  const safePaid = Number.isFinite(rawPaid) ? Math.max(0, rawPaid) : 0;
  const clampedPaid = Math.min(safePaid, Math.max(0, orderTotal));
  const dueAmount = Math.max(0, orderTotal - clampedPaid);
  const status = getPurchasePaymentStatus(orderTotal, clampedPaid);
  const isOverpaid = orderTotal > 0 && safePaid > orderTotal;

  return (
    <div className="rounded-2xl border border-zinc-200/70 bg-[#F7F8FA] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
          <Wallet className="h-3.5 w-3.5 text-[#0D7A47]" />
          <span>Payment Details</span>
        </div>
        <PurchaseStatusBadge status={status} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <span className="block text-[11px] font-medium text-zinc-500 mb-1">
            Order Total
          </span>
          <div className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-bold text-zinc-900 tabular-nums">
            ৳
            {orderTotal.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
        </div>

        <label className="block">
          <span className="block text-[11px] font-medium text-zinc-500 mb-1">
            Paid Amount
          </span>
          <input
            type="number"
            min={0}
            max={orderTotal > 0 ? orderTotal : undefined}
            step="0.01"
            value={paidAmount}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "") {
                onPaidAmountChange("");
                return;
              }
              const num = Number(val);
              if (Number.isFinite(num) && orderTotal > 0 && num > orderTotal) {
                onPaidAmountChange(String(orderTotal));
                return;
              }
              onPaidAmountChange(val);
            }}
            placeholder="0"
            className={`w-full rounded-xl border bg-white px-3.5 py-2 text-sm font-semibold tabular-nums outline-none focus:border-[#0D7A47] ${
              isOverpaid
                ? "border-red-300 text-red-600"
                : "border-zinc-200 text-zinc-900"
            }`}
          />
          {orderTotal > 0 && (
            <button
              type="button"
              onClick={() => onPaidAmountChange(String(orderTotal))}
              className="mt-1 text-[10.5px] font-semibold text-[#0D7A47] hover:underline cursor-pointer"
            >
              Pay full (৳
              {orderTotal.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
              )
            </button>
          )}
        </label>

        <label className="block">
          <span className="block text-[11px] font-medium text-zinc-500 mb-1">
            Payment Method
          </span>
          <select
            value={paymentMethod}
            onChange={(e) =>
              onPaymentMethodChange(e.target.value as PaymentMethod)
            }
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 outline-none focus:border-[#0D7A47]"
          >
            {PURCHASE_PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 text-xs">
        <span className="text-zinc-500">Live Due Amount Preview</span>
        <span
          className={`font-bold text-sm tabular-nums ${
            dueAmount > 0 ? "text-amber-600" : "text-[#0D7A47]"
          }`}
        >
          ৳
          {dueAmount.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </span>
      </div>
      {isOverpaid && (
        <p className="text-[11px] font-medium text-red-600">
          Paid amount cannot exceed Order Total.
        </p>
      )}
    </div>
  );
}
