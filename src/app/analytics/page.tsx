"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, TrendingUp, Wallet } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  DashboardReportSummary,
  ExpenseRecord,
  expenseService,
  ProfitLossReport,
  reportService,
} from "@/services/backend";

export default function AnalyticsPage() {
  const toast = useToast();
  const [summary, setSummary] = useState<DashboardReportSummary | null>(null);
  const [pnl, setPnl] = useState<ProfitLossReport | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);

  // Expense form
  const [showExpForm, setShowExpForm] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expCategory, setExpCategory] = useState("MISC");
  const [expAmount, setExpAmount] = useState("100");

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [dashRes, pnlRes, expRes] = await Promise.all([
        reportService.getDashboard(),
        reportService.getProfitLoss(startDate || undefined, endDate || undefined),
        expenseService.getAll(),
      ]);
      setSummary(dashRes.data);
      setPnl(pnlRes.data);
      setExpenses(Array.isArray(expRes.data) ? expRes.data : []);
    } catch (err) {
      const isAuth =
        err instanceof ApiError && (err.status === 401 || err.status === 403);
      setError({
        msg:
          err instanceof Error
            ? err.message
            : "Financial reports require an OWNER backend session.",
        auth: isAuth,
      });
    }
  }, [startDate, endDate]);

  useEffect(() => {
    let active = true;
    Promise.all([
      reportService.getDashboard(),
      reportService.getProfitLoss(startDate || undefined, endDate || undefined),
      expenseService.getAll(),
    ])
      .then(([dashRes, pnlRes, expRes]) => {
        if (!active) return;
        setError(null);
        setSummary(dashRes.data);
        setPnl(pnlRes.data);
        setExpenses(Array.isArray(expRes.data) ? expRes.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Financial reports require an OWNER backend session.",
          auth: isAuth,
        });
      });
    return () => {
      active = false;
    };
  }, [startDate, endDate]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await expenseService.create({
        title: expTitle,
        category: expCategory,
        amount: Number(expAmount),
      });
      setExpenses((prev) => [res.data, ...prev]);
      setExpTitle("");
      setShowExpForm(false);
      toast.success(`Recorded expense "${res.data.title}".`);
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record expense.");
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await expenseService.remove(id);
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      toast.success("Expense deleted successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete expense.");
    }
  };

  return (
    <AppShell
      title="Analytics"
      titleMuted="& Profit/Loss"
      subtitle="Owner financial reports (/reports/dashboard, /reports/profit-loss) & expenses (/expenses)"
      actions={
        <>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Start date"
            className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 border border-zinc-200/80 outline-none"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 border border-zinc-200/80 outline-none"
          />
          <button
            type="button"
            onClick={() => setShowExpForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Expense</span>
          </button>
        </>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void loadData()}
        />
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="gsap-bento-card rounded-[24px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-5 text-white shadow-[0_10px_24px_rgba(13,122,71,0.22)]">
          <p className="text-xs font-medium text-emerald-100/85">
            Net Profit
          </p>
          <div className="mt-2 text-[28px] font-bold">
            <AnimatedNumber
              value={pnl?.summary.netProfit ?? 0}
              decimals={2}
              prefix="$"
            />
          </div>
          <p className="mt-2 text-[11.5px] text-emerald-100/80">
            Gross profit minus operating expenses
          </p>
        </div>

        <div className="gsap-bento-card bento-card p-5">
          <p className="text-xs font-medium text-zinc-400">Net Sales Revenue</p>
          <div className="mt-2 text-[28px] font-bold text-zinc-900">
            <AnimatedNumber
              value={pnl?.summary.netSales ?? summary?.sales.totalRevenue ?? 0}
              decimals={2}
              prefix="$"
              mutedDecimals
            />
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-400">
            {pnl?.summary.invoiceCount ?? summary?.sales.totalInvoices ?? 0} total invoices
          </p>
        </div>

        <div className="gsap-bento-card bento-card p-5">
          <p className="text-xs font-medium text-zinc-400">
            Available Stock Valuation
          </p>
          <div className="mt-2 text-[28px] font-bold text-zinc-900">
            <AnimatedNumber
              value={summary?.stock.totalStockValuation ?? 0}
              decimals={2}
              prefix="$"
              mutedDecimals
            />
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-400">
            {summary?.stock.totalAvailableUnits ?? 0} units ({summary?.stock.newUnits ?? 0} NEW, {summary?.stock.usedUnits ?? 0} USED)
          </p>
        </div>

        <div className="gsap-bento-card bento-card p-5">
          <p className="text-xs font-medium text-zinc-400">Total Expenses</p>
          <div className="mt-2 text-[28px] font-bold text-zinc-900">
            <AnimatedNumber
              value={pnl?.summary.totalExpenses ?? summary?.expenses.totalExpenses ?? 0}
              decimals={2}
              prefix="$"
              mutedDecimals
            />
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-400">
            Customer Due: ${(summary?.sales.totalCustomerDue ?? 0).toFixed(2)}
          </p>
        </div>
      </div>

      <AnimatedModal
        open={showExpForm}
        onClose={() => setShowExpForm(false)}
        title="Add Operating Expense"
        subtitle="Record an expense entry to update Profit & Loss"
        icon={<Wallet className="h-4 w-4" />}
      >
        <form onSubmit={handleCreateExpense} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Expense Title
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Warehouse Rent"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                placeholder="RENT / UTILITY / SALARY"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Amount (USD)
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowExpForm(false)}
              className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              Save Expense
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* P&L Breakdown + Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-zinc-900">
                Profit & Loss Breakdown
              </h2>
              <p className="text-xs text-zinc-400">
                {pnl?.period.startDate || "ALL_TIME"} → {pnl?.period.endDate || "PRESENT"}
              </p>
            </div>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            {[
              ["Gross Sales", pnl?.summary.totalGrossSales ?? 0],
              ["Discounts", pnl?.summary.totalDiscount ?? 0],
              ["Net Sales", pnl?.summary.netSales ?? 0],
              ["Cost of Goods Sold (COGS)", pnl?.summary.costOfGoodsSold ?? 0],
              ["Gross Profit", pnl?.summary.grossProfit ?? 0],
              ["Operating Expenses", pnl?.summary.totalExpenses ?? 0],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between border-b border-zinc-100/80 pb-2"
              >
                <dt className="text-zinc-500">{label}</dt>
                <dd className="font-semibold text-zinc-900 tabular-nums">
                  ${Number(val).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F6F8] text-zinc-700">
              <Wallet className="h-4 w-4 text-[#0D7A47]" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-zinc-900">
                Expenses Ledger
              </h2>
              <p className="text-xs text-zinc-400">
                Operating costs recorded in backend
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto thin-scrollbar">
            {expenses.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                No expenses recorded yet.
              </p>
            ) : (
              expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-4 py-3"
                >
                  <div>
                    <p className="text-[13.5px] font-semibold text-zinc-900">
                      {exp.title}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {exp.category} · {new Date(exp.expenseDate).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[13.5px] font-semibold text-zinc-900 tabular-nums">
                      ${Number(exp.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteExpense(exp.id)}
                      aria-label={`Delete ${exp.title}`}
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
