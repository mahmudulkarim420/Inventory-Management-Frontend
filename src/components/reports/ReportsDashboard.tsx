"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Download,
  FileBarChart2,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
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

type PeriodPreset = "all" | "month" | "30d" | "quarter" | "year";

const EXPENSE_CATEGORIES = ["RENT", "UTILITY", "SALARY", "MISC"] as const;

function formatCurrency(value: number): string {
  return `৳${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toIsoDateInput(d: Date): string {
  return d.toISOString().slice(0, 10);
}

interface ReportsDashboardProps {
  title?: string;
  titleMuted?: string;
  subtitle?: string;
}

export function ReportsDashboard({
  title = "Financial",
  titleMuted = "Reports",
  subtitle = "Live Profit & Loss, stock valuation, cashflow & expenses (/api/v1/reports)",
}: ReportsDashboardProps) {
  const toast = useToast();
  const [summary, setSummary] = useState<DashboardReportSummary | null>(null);
  const [pnl, setPnl] = useState<ProfitLossReport | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const [preset, setPreset] = useState<PeriodPreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Add Expense modal
  const [showExpForm, setShowExpForm] = useState(false);
  const [submittingExp, setSubmittingExp] = useState(false);
  const [deletingExpId, setDeletingExpId] = useState<string | null>(null);
  const [expTitle, setExpTitle] = useState("");
  const [expCategory, setExpCategory] = useState("MISC");
  const [expAmount, setExpAmount] = useState("100");
  const [expDate, setExpDate] = useState("");
  const [expNotes, setExpNotes] = useState("");

  const { startIso, endIso } = useMemo(() => {
    return {
      startIso: startDate
        ? new Date(`${startDate}T00:00:00.000Z`).toISOString()
        : undefined,
      endIso: endDate
        ? new Date(`${endDate}T23:59:59.999Z`).toISOString()
        : undefined,
    };
  }, [startDate, endDate]);

  const applyPreset = (next: PeriodPreset) => {
    setPreset(next);
    const now = new Date();
    if (next === "all") {
      setStartDate("");
      setEndDate("");
      return;
    }
    const todayStr = toIsoDateInput(now);
    setEndDate(todayStr);

    if (next === "month") {
      const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      setStartDate(toIsoDateInput(first));
    } else if (next === "30d") {
      const ago = new Date(now.getTime() - 29 * 86400000);
      setStartDate(toIsoDateInput(ago));
    } else if (next === "quarter") {
      const qMonth = Math.floor(now.getUTCMonth() / 3) * 3;
      const qStart = new Date(Date.UTC(now.getUTCFullYear(), qMonth, 1));
      setStartDate(toIsoDateInput(qStart));
    } else if (next === "year") {
      const yStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      setStartDate(toIsoDateInput(yStart));
    }
  };

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [dashRes, pnlRes, expRes] = await Promise.all([
          reportService.getDashboard(),
          reportService.getProfitLoss(startIso, endIso),
          expenseService.getAll({ startDate: startIso, endDate: endIso }),
        ]);
        setError(null);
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
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [startIso, endIso]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      reportService.getDashboard(),
      reportService.getProfitLoss(startIso, endIso),
      expenseService.getAll({ startDate: startIso, endDate: endIso }),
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
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [startIso, endIso]);

  const openExpenseModal = () => {
    setExpTitle("");
    setExpCategory("MISC");
    setExpAmount("100");
    setExpDate(new Date().toISOString().slice(0, 10));
    setExpNotes("");
    setShowExpForm(true);
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(expAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Amount must be greater than 0.");
      return;
    }

    setSubmittingExp(true);
    try {
      const res = await expenseService.create({
        title: expTitle.trim(),
        category: expCategory.trim().toUpperCase(),
        amount: numericAmount,
        expenseDate: expDate
          ? new Date(`${expDate}T12:00:00.000Z`).toISOString()
          : undefined,
        notes: expNotes.trim() || undefined,
      });
      setShowExpForm(false);
      toast.success(`Recorded expense "${res.data.title}".`);
      await loadData(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to record expense."
      );
    } finally {
      setSubmittingExp(false);
    }
  };

  const handleDeleteExpense = async (exp: ExpenseRecord) => {
    setDeletingExpId(exp.id);
    try {
      await expenseService.remove(exp.id);
      toast.success(`Deleted expense "${exp.title}".`);
      await loadData(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete expense."
      );
    } finally {
      setDeletingExpId(null);
    }
  };

  const handleExportCsv = () => {
    const rows: Array<[string, string | number]> = [
      ["Period Start", startDate || "ALL_TIME"],
      ["Period End", endDate || "PRESENT"],
      ["Invoices in Period", pnl?.summary.invoiceCount ?? 0],
      ["Gross Sales", pnl?.summary.totalGrossSales ?? 0],
      ["Discounts", pnl?.summary.totalDiscount ?? 0],
      ["Net Sales", pnl?.summary.netSales ?? 0],
      ["Cost of Goods Sold (COGS)", pnl?.summary.costOfGoodsSold ?? 0],
      ["Gross Profit", pnl?.summary.grossProfit ?? 0],
      ["Operating Expenses", pnl?.summary.totalExpenses ?? 0],
      ["Net Profit", pnl?.summary.netProfit ?? 0],
      ["---", "---"],
      ["All-Time Total Revenue", summary?.sales.totalRevenue ?? 0],
      ["All-Time Total Collected", summary?.sales.totalCollected ?? 0],
      ["All-Time Customer Due", summary?.sales.totalCustomerDue ?? 0],
      ["All-Time Purchase Cost", summary?.purchases.totalPurchaseCost ?? 0],
      ["Available Stock Units", summary?.stock.totalAvailableUnits ?? 0],
      ["Available Stock Valuation", summary?.stock.totalStockValuation ?? 0],
    ];
    const csv = [
      "Metric,Value",
      ...rows.map(([k, v]) => `"${String(k).replaceAll('"', '""')}","${v}"`),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `financial-report-${startDate || "all"}-to-${endDate || "present"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Exported financial report CSV.");
  };

  const netSales = pnl?.summary.netSales ?? 0;
  const grossProfit = pnl?.summary.grossProfit ?? 0;
  const netProfit = pnl?.summary.netProfit ?? 0;
  const grossMargin = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
  const netMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

  const totalRevenueAll = summary?.sales.totalRevenue ?? 0;
  const totalCollectedAll = summary?.sales.totalCollected ?? 0;
  const collectionRate =
    totalRevenueAll > 0 ? Math.min(100, (totalCollectedAll / totalRevenueAll) * 100) : 0;

  const totalStockVal = summary?.stock.totalStockValuation ?? 0;
  const newStockVal = summary?.stock.newStockValuation ?? 0;
  const newStockShare =
    totalStockVal > 0 ? Math.min(100, (newStockVal / totalStockVal) * 100) : 0;

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const exp of expenses) {
      const cat = exp.category.toUpperCase();
      const amt = Number(exp.amount);
      map.set(cat, (map.get(cat) ?? 0) + amt);
      total += amt;
    }
    return {
      total,
      entries: Array.from(map.entries())
        .map(([category, amount]) => ({
          category,
          amount,
          share: total > 0 ? (amount / total) * 100 : 0,
        }))
        .sort((a, b) => b.amount - a.amount),
    };
  }, [expenses]);

  return (
    <AppShell
      title={title}
      titleMuted={titleMuted}
      subtitle={subtitle}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary && !pnl}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openExpenseModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Expense</span>
          </button>
        </div>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void loadData()}
        />
      )}

      {/* Period Filter Bar */}
      <div className="gsap-bento-card bento-card p-4 sm:p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", "All Time"],
              ["month", "This Month"],
              ["30d", "Last 30 Days"],
              ["quarter", "This Quarter"],
              ["year", "This Year"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyPreset(id)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                preset === id
                  ? "bg-[#0D7A47] text-white"
                  : "bg-[#F4F5F6] text-zinc-600 hover:bg-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-[#FAFBFB] px-3 py-1.5 text-xs text-zinc-600">
            <Calendar className="h-3.5 w-3.5 text-zinc-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset("all");
                setStartDate(e.target.value);
              }}
              aria-label="Start date"
              className="bg-transparent outline-none text-xs"
            />
            <span className="text-zinc-300">–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset("all");
                setEndDate(e.target.value);
              }}
              aria-label="End date"
              className="bg-transparent outline-none text-xs"
            />
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="gsap-bento-card rounded-[24px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-5 text-white shadow-[0_10px_24px_rgba(13,122,71,0.22)]">
          <p className="text-xs font-medium text-emerald-100/85">Net Profit</p>
          <div className="mt-2 text-[28px] font-bold">
            <AnimatedNumber value={netProfit} decimals={2} prefix="৳" />
          </div>
          <p className="mt-2 text-[11.5px] text-emerald-100/80">
            Net margin: {netMargin.toFixed(1)}% · Gross profit{" "}
            {formatCurrency(grossProfit)}
          </p>
        </div>

        <div className="gsap-bento-card bento-card p-5">
          <p className="text-xs font-medium text-zinc-400">Net Sales Revenue</p>
          <div className="mt-2 text-[28px] font-bold text-zinc-900">
            <AnimatedNumber
              value={pnl?.summary.netSales ?? summary?.sales.totalRevenue ?? 0}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-400">
            {pnl?.summary.invoiceCount ?? summary?.sales.totalInvoices ?? 0} invoices
            in period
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
              prefix="৳"
              mutedDecimals
            />
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-400">
            {summary?.stock.totalAvailableUnits ?? 0} units (
            {summary?.stock.newUnits ?? 0} NEW, {summary?.stock.usedUnits ?? 0} USED)
          </p>
        </div>

        <div className="gsap-bento-card bento-card p-5">
          <p className="text-xs font-medium text-zinc-400">
            Period Operating Expenses
          </p>
          <div className="mt-2 text-[28px] font-bold text-zinc-900">
            <AnimatedNumber
              value={pnl?.summary.totalExpenses ?? summary?.expenses.totalExpenses ?? 0}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
          <p className="mt-2 text-[11.5px] text-zinc-400">
            {expenses.length} entries · All-time due{" "}
            {formatCurrency(summary?.sales.totalCustomerDue ?? 0)}
          </p>
        </div>
      </div>

      {/* Add Expense Modal */}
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
                minLength={2}
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                placeholder="RENT / UTILITY / SALARY"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm uppercase outline-none focus:border-[#0D7A47] focus:bg-white"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {EXPENSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setExpCategory(cat)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      expCategory.toUpperCase() === cat
                        ? "bg-[#0D7A47] text-white"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Amount (BDT)
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Expense Date
              </label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Notes
              </label>
              <input
                type="text"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                placeholder="Optional note"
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
              disabled={submittingExp}
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
            >
              {submittingExp ? "Saving..." : "Save Expense"}
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* P&L Statement + Cashflow & Stock Valuation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-100">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[15.5px] font-semibold text-zinc-900">
                  Profit & Loss Statement
                </h2>
                <p className="text-xs text-zinc-400">
                  {startDate || "ALL_TIME"} → {endDate || "PRESENT"}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#E7F4ED] px-2.5 py-1 text-[11px] font-semibold text-[#0D7A47]">
              Gross Margin {grossMargin.toFixed(1)}%
            </span>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            {[
              ["Gross Sales", pnl?.summary.totalGrossSales ?? 0, false],
              ["Less: Discounts", -(pnl?.summary.totalDiscount ?? 0), false],
              ["Net Sales", pnl?.summary.netSales ?? 0, true],
              [
                "Less: Cost of Goods Sold (COGS)",
                -(pnl?.summary.costOfGoodsSold ?? 0),
                false,
              ],
              ["Gross Profit", pnl?.summary.grossProfit ?? 0, true],
              [
                "Less: Operating Expenses",
                -(pnl?.summary.totalExpenses ?? 0),
                false,
              ],
            ].map(([label, val, emphasize]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between border-b border-zinc-100/80 pb-2"
              >
                <dt
                  className={
                    emphasize ? "font-medium text-zinc-800" : "text-zinc-500"
                  }
                >
                  {label}
                </dt>
                <dd
                  className={`tabular-nums ${
                    emphasize
                      ? "font-bold text-zinc-900"
                      : "font-semibold text-zinc-700"
                  }`}
                >
                  {Number(val) < 0
                    ? `-${formatCurrency(Math.abs(Number(val)))}`
                    : formatCurrency(Number(val))}
                </dd>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-xl bg-[#F4FBF7] px-3.5 py-2.5">
              <dt className="font-semibold text-[#0D7A47]">Net Profit</dt>
              <dd
                className={`text-base font-bold tabular-nums ${
                  netProfit >= 0 ? "text-[#0D7A47]" : "text-red-600"
                }`}
              >
                {netProfit < 0
                  ? `-${formatCurrency(Math.abs(netProfit))}`
                  : formatCurrency(netProfit)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F6F8] text-zinc-700">
              <Layers className="h-4 w-4 text-[#0D7A47]" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-zinc-900">
                Cashflow & Stock Valuation
              </h2>
              <p className="text-xs text-zinc-400">
                All-time receivables, procurement & inventory value
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Sales Collection Progress */}
            <div className="rounded-2xl bg-[#F8F9FA] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-600">
                  Sales Collection Rate ({summary?.sales.totalInvoices ?? 0}{" "}
                  invoices)
                </span>
                <span className="font-semibold text-[#0D7A47] tabular-nums">
                  {collectionRate.toFixed(1)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                <div
                  className="h-full rounded-full bg-[#0D7A47] transition-all duration-500"
                  style={{ width: `${collectionRate}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                <span>Collected: {formatCurrency(totalCollectedAll)}</span>
                <span>
                  Customer Due:{" "}
                  {formatCurrency(summary?.sales.totalCustomerDue ?? 0)}
                </span>
              </div>
            </div>

            {/* Stock Valuation Split */}
            <div className="rounded-2xl bg-[#F8F9FA] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-600">
                  Stock Condition Split ({summary?.stock.totalAvailableUnits ?? 0}{" "}
                  units)
                </span>
                <span className="font-semibold text-zinc-800 tabular-nums">
                  {formatCurrency(totalStockVal)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                <div
                  className="h-full rounded-full bg-[#0D7A47] transition-all duration-500"
                  style={{ width: `${newStockShare}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                <span>
                  NEW ({summary?.stock.newUnits ?? 0}):{" "}
                  {formatCurrency(newStockVal)}
                </span>
                <span>
                  USED ({summary?.stock.usedUnits ?? 0}):{" "}
                  {formatCurrency(summary?.stock.usedStockValuation ?? 0)}
                </span>
              </div>
            </div>

            {/* Procurement Totals */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F8F9FA] p-3.5">
                <p className="text-[11px] font-medium text-zinc-400">
                  Total Purchases
                </p>
                <p className="mt-1 text-lg font-bold text-zinc-900 tabular-nums">
                  {summary?.purchases.totalPurchases ?? 0} orders
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8F9FA] p-3.5">
                <p className="text-[11px] font-medium text-zinc-400">
                  Total Purchase Cost
                </p>
                <p className="mt-1 text-lg font-bold text-zinc-900 tabular-nums">
                  {formatCurrency(summary?.purchases.totalPurchaseCost ?? 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Expense Category Breakdown & Period Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
              <FileBarChart2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-zinc-900">
                Expenses by Category
              </h2>
              <p className="text-xs text-zinc-400">
                Distribution for selected period
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {expenseByCategory.entries.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                {loading
                  ? "Loading category breakdown..."
                  : "No expenses in this period."}
              </p>
            ) : (
              expenseByCategory.entries.map((item) => (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-800">
                      {item.category}
                    </span>
                    <span className="text-zinc-500 tabular-nums">
                      {formatCurrency(item.amount)} ({item.share.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-[#0D7A47]"
                      style={{ width: `${Math.min(100, item.share)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F6F8] text-zinc-700">
              <Wallet className="h-4 w-4 text-[#0D7A47]" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-zinc-900">
                Period Expenses Ledger
              </h2>
              <p className="text-xs text-zinc-400">
                {expenses.length} operating cost entries in selected range
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto thin-scrollbar">
            {expenses.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                {loading
                  ? "Loading expenses..."
                  : "No expenses recorded for this period."}
              </p>
            ) : (
              expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F9FA] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[13.5px] font-semibold text-zinc-900 truncate">
                        {exp.title}
                      </p>
                      <span className="rounded-full bg-[#E7F4ED] px-2 py-0.5 text-[10px] font-semibold text-[#0D7A47]">
                        {exp.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {new Date(exp.expenseDate).toLocaleDateString()}
                      {exp.notes ? ` · ${exp.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[13.5px] font-semibold text-zinc-900 tabular-nums">
                      {formatCurrency(Number(exp.amount))}
                    </span>
                    <button
                      type="button"
                      disabled={deletingExpId === exp.id}
                      onClick={() => void handleDeleteExpense(exp)}
                      aria-label={`Delete ${exp.title}`}
                      className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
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
