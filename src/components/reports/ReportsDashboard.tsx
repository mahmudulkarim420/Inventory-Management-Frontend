"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Download,
  FileBarChart2,
  Layers,
  Printer,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthGuard";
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
  subtitle = "Profit & Loss statement, stock valuation, cashflow, and cost breakdown",
}: ReportsDashboardProps) {
  const router = useRouter();
  const toast = useToast();
  const { isOwner, loading: authLoading } = useAuth();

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

  // Redirect STAFF users cleanly away from Owner-only reports
  useEffect(() => {
    if (!authLoading && !isOwner) {
      router.replace("/");
    }
  }, [authLoading, isOwner, router]);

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
      const first = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
      );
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
      if (!isOwner) return;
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
    [startIso, endIso, isOwner]
  );

  useEffect(() => {
    if (authLoading || !isOwner) return;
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
  }, [startIso, endIso, authLoading, isOwner]);

  const handleExportCsv = () => {
    const rows: Array<[string, string | number]> = [
      ["Period Start", startDate || "ALL_TIME"],
      ["Period End", endDate || "PRESENT"],
      ["Invoices in Period", pnl?.summary.invoiceCount ?? 0],
      ["Gross Sales (BDT)", pnl?.summary.totalGrossSales ?? 0],
      ["Discounts (BDT)", pnl?.summary.totalDiscount ?? 0],
      ["Net Sales (BDT)", pnl?.summary.netSales ?? 0],
      ["Cost of Goods Sold (COGS) (BDT)", pnl?.summary.costOfGoodsSold ?? 0],
      ["Gross Profit (BDT)", pnl?.summary.grossProfit ?? 0],
      ["Operating Expenses (BDT)", pnl?.summary.totalExpenses ?? 0],
      ["Net Profit (BDT)", pnl?.summary.netProfit ?? 0],
      ["---", "---"],
      ["All-Time Total Revenue (BDT)", summary?.sales.totalRevenue ?? 0],
      ["All-Time Total Collected (BDT)", summary?.sales.totalCollected ?? 0],
      ["All-Time Customer Due (BDT)", summary?.sales.totalCustomerDue ?? 0],
      [
        "All-Time Purchase Cost (BDT)",
        summary?.purchases.totalPurchaseCost ?? 0,
      ],
      ["Available Stock Units", summary?.stock.totalAvailableUnits ?? 0],
      [
        "Available Stock Valuation (BDT)",
        summary?.stock.totalStockValuation ?? 0,
      ],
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
    totalRevenueAll > 0
      ? Math.min(100, (totalCollectedAll / totalRevenueAll) * 100)
      : 0;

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
        isOwner ? (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={refreshing}
              aria-label="Refresh reports"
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
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!summary && !pnl}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Statement</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {!isOwner ? (
        <div className="gsap-bento-card bento-card p-8 max-w-lg mx-auto text-center space-y-4">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Owner Access Only
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Financial reports, Profit &amp; Loss statements, and stock
              valuation analytics are restricted to store owners.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096138]"
          >
            <span>Return to Dashboard</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <>
          {error && (
            <BackendNotice
              message={error.msg}
              isAuthError={error.auth}
              onRetry={() => void loadData()}
            />
          )}

          {/* Print Header Summary (visible when printing) */}
          <div className="hidden print:block pb-3 border-b border-zinc-200">
            <p className="text-sm font-bold text-[#0D7A47]">
              Stockora Financial Statement
            </p>
            <p className="text-xs text-zinc-500">
              Period: {startDate || "All Time"} → {endDate || "Present"} ·
              Generated {new Date().toLocaleDateString()}
            </p>
          </div>

          {/* Period Filter Bar */}
          <div className="gsap-bento-card bento-card p-4 sm:p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 print:grid-cols-2 print:gap-3">
            <div className="gsap-bento-card rounded-[24px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-5 text-white shadow-[0_10px_24px_rgba(13,122,71,0.22)] print:shadow-none print:border print:border-zinc-300 print:text-zinc-900">
              <p className="text-xs font-medium text-emerald-100/85 print:text-zinc-500">
                Net Profit
              </p>
              <div className="mt-2 text-[28px] font-bold">
                <AnimatedNumber value={netProfit} decimals={2} prefix="৳" />
              </div>
              <p className="mt-2 text-[11.5px] text-emerald-100/80 print:text-zinc-500">
                Net margin: {netMargin.toFixed(1)}% · Gross profit{" "}
                {formatCurrency(grossProfit)}
              </p>
            </div>

            <div className="gsap-bento-card bento-card p-5 print:shadow-none">
              <p className="text-xs font-medium text-zinc-400">
                Net Sales Revenue
              </p>
              <div className="mt-2 text-[28px] font-bold text-zinc-900">
                <AnimatedNumber
                  value={
                    pnl?.summary.netSales ?? summary?.sales.totalRevenue ?? 0
                  }
                  decimals={2}
                  prefix="৳"
                  mutedDecimals
                />
              </div>
              <p className="mt-2 text-[11.5px] text-zinc-400">
                {pnl?.summary.invoiceCount ??
                  summary?.sales.totalInvoices ??
                  0}{" "}
                {(pnl?.summary.invoiceCount ??
                  summary?.sales.totalInvoices ??
                  0) === 1
                  ? "invoice"
                  : "invoices"}{" "}
                in period
              </p>
            </div>

            <div className="gsap-bento-card bento-card p-5 print:shadow-none">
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
                {summary?.stock.newUnits ?? 0} NEW,{" "}
                {summary?.stock.usedUnits ?? 0} USED)
              </p>
            </div>

            <div className="gsap-bento-card bento-card p-5 print:shadow-none">
              <p className="text-xs font-medium text-zinc-400">
                Period Operating Expenses
              </p>
              <div className="mt-2 text-[28px] font-bold text-zinc-900">
                <AnimatedNumber
                  value={
                    pnl?.summary.totalExpenses ??
                    summary?.expenses.totalExpenses ??
                    0
                  }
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

          {/* P&L Statement + Cashflow & Stock Valuation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:grid-cols-2 print:gap-3">
            <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-6 print:shadow-none">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-100">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-[15.5px] font-semibold text-zinc-900">
                      Profit &amp; Loss Statement
                    </h2>
                    <p className="text-xs text-zinc-400">
                      {startDate || "All Time"} → {endDate || "Present"}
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
                  [
                    "Less: Discounts",
                    -(pnl?.summary.totalDiscount ?? 0),
                    false,
                  ],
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
                        emphasize
                          ? "font-medium text-zinc-800"
                          : "text-zinc-500"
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

            <div className="gsap-bento-card bento-card p-5 sm:p-6 lg:col-span-6 space-y-5 print:shadow-none">
              <div className="flex items-center gap-2.5 pb-4 border-b border-zinc-100">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F6F8] text-zinc-700">
                  <Layers className="h-4 w-4 text-[#0D7A47]" />
                </span>
                <div>
                  <h2 className="text-[15.5px] font-semibold text-zinc-900">
                    Cashflow &amp; Stock Valuation
                  </h2>
                  <p className="text-xs text-zinc-400">
                    All-time receivables, procurement &amp; inventory value
                  </p>
                </div>
              </div>

              <div className="space-y-4">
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

                <div className="rounded-2xl bg-[#F8F9FA] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-600">
                      Stock Condition Split (
                      {summary?.stock.totalAvailableUnits ?? 0} units)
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

          {/* Expenses by Category Breakdown */}
          <div className="gsap-bento-card bento-card p-5 sm:p-6 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-100">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                  <FileBarChart2 className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[15.5px] font-semibold text-zinc-900">
                    Expenses by Category
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Operating cost distribution for the selected period (
                    {expenses.length}{" "}
                    {expenses.length === 1 ? "entry" : "entries"})
                  </p>
                </div>
              </div>
              <Link
                href="/expenses"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D7A47] hover:underline print:hidden"
              >
                <span>Manage Expenses Ledger</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {expenseByCategory.entries.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                {loading
                  ? "Loading category breakdown..."
                  : "No expenses recorded in this period."}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {expenseByCategory.entries.map((item) => (
                  <div
                    key={item.category}
                    className="rounded-2xl bg-[#F8F9FA] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-900">
                        {item.category}
                      </span>
                      <span className="font-semibold text-[#0D7A47] tabular-nums">
                        {item.share.toFixed(1)}%
                      </span>
                    </div>
                    <p className="text-sm font-bold text-zinc-900 tabular-nums">
                      {formatCurrency(item.amount)}
                    </p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200/80">
                      <div
                        className="h-full rounded-full bg-[#0D7A47]"
                        style={{ width: `${Math.min(100, item.share)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
