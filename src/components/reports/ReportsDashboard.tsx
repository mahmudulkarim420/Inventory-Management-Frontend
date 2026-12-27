"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Download,
  Layers,
  Printer,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthGuard";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import {
  DateRangeFilter,
  DateRangeValue,
  toDateRangeBounds,
} from "@/components/ui/DateRangeFilter";
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  DashboardReportSummary,
  ProfitLossReport,
  reportService,
} from "@/services/backend";

function formatCurrency(value: number): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-৳${formatted}` : `৳${formatted}`;
}

interface ReportsDashboardProps {
  title?: string;
  titleMuted?: string;
  subtitle?: string;
}

export function ReportsDashboard({
  title = "Financial",
  titleMuted = "Reports",
  subtitle = "Profit & Loss statement, stock valuation, and cashflow breakdown",
}: ReportsDashboardProps) {
  const toast = useToast();
  const { loading: authLoading } = useAuth();

  const [summary, setSummary] = useState<DashboardReportSummary | null>(null);
  const [pnl, setPnl] = useState<ProfitLossReport | null>(null);

  const [dateRange, setDateRange] = useState<DateRangeValue>({
    startDate: "",
    endDate: "",
  });
  const startDate = dateRange.startDate;
  const endDate = dateRange.endDate;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  const { startIso, endIso } = useMemo(
    () => toDateRangeBounds(startDate, endDate),
    [startDate, endDate]
  );

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [dashRes, pnlRes] = await Promise.all([
          reportService.getDashboard(),
          reportService.getProfitLoss(startIso, endIso),
        ]);
        setError(null);
        setSummary(dashRes.data);
        setPnl(pnlRes.data);
      } catch (err) {
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Unable to load financial reports.",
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
    if (authLoading) return;
    let active = true;
    Promise.all([
      reportService.getDashboard(),
      reportService.getProfitLoss(startIso, endIso),
    ])
      .then(([dashRes, pnlRes]) => {
        if (!active) return;
        setError(null);
        setSummary(dashRes.data);
        setPnl(pnlRes.data);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Unable to load financial reports.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [startIso, endIso, authLoading]);

  const handleExportCsv = () => {
    const rows: Array<[string, string | number]> = [
      ["Period Start", startDate || "ALL_TIME"],
      ["Period End", endDate || "PRESENT"],
      ["Invoices in Period", pnl?.summary.invoiceCount ?? 0],
      ["Gross Sales (BDT)", pnl?.summary.totalGrossSales ?? 0],
      ["Net Sales (BDT)", pnl?.summary.netSales ?? 0],
      ["Cost of Goods Sold (COGS) (BDT)", cogs],
      ["Net Profit (BDT)", netProfit],
      ["---", "---"],
      ["All-Time Total Revenue (BDT)", summary?.sales.totalRevenue ?? 0],
      ["All-Time Total Collected (BDT)", summary?.sales.totalCollected ?? 0],
      ["All-Time Customer Due (BDT)", summary?.sales.totalCustomerDue ?? 0],
      [
        "All-Time Supplier Due (BDT)",
        summary?.purchases.totalSupplierDue ?? 0,
      ],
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
  const cogs = pnl?.summary.costOfGoodsSold ?? 0;
  const grossProfit = pnl?.summary.grossProfit ?? netSales - cogs;
  const netProfit = netSales - cogs;
  const grossMargin = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
  const netMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

  const totalRevenueAll = summary?.sales.totalRevenue ?? 0;
  const totalCollectedAll = summary?.sales.totalCollected ?? 0;
  const collectionRate =
    totalRevenueAll > 0
      ? Math.min(100, (totalCollectedAll / totalRevenueAll) * 100)
      : 0;

  const totalStockVal = summary?.stock.totalStockValuation ?? 0;
  const totalPurchaseCostAll = summary?.purchases.totalPurchaseCost ?? 0;
  const totalCustomerDueAll = summary?.sales.totalCustomerDue ?? 0;
  const totalSupplierDueAll = summary?.purchases.totalSupplierDue ?? 0;
  const supplierPaidAll =
    summary?.purchases.totalPaidToSuppliers ??
    Math.max(0, totalPurchaseCostAll - totalSupplierDueAll);
  const simpleNetCashFlow = totalCollectedAll - supplierPaidAll;
  const netBusinessPosition =
    netSales + totalCustomerDueAll - totalPurchaseCostAll - totalSupplierDueAll;

  return (
    <AppShell
      title={title}
      titleMuted={titleMuted}
      subtitle={subtitle}
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2 print:hidden">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={refreshing}
            aria-label="Refresh reports"
            title="Refresh reports"
            className="inline-flex h-8 w-8 sm:h-9 sm:w-auto sm:px-3.5 shrink-0 items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white text-[13px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary && !pnl}
            aria-label="Export CSV"
            title="Export CSV"
            className="inline-flex h-8 w-8 sm:h-9 sm:w-auto sm:px-3.5 shrink-0 items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white text-[13px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!summary && !pnl}
            aria-label="Print Statement"
            title="Print Statement"
            className="inline-flex h-8 w-8 sm:h-9 sm:w-auto sm:px-4 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#0D7A47] text-[13px] font-semibold text-white hover:bg-[#096138] disabled:opacity-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print Statement</span>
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

          {/* Print Header Summary (visible when printing) */}
          <div className="hidden print:block pb-3 border-b border-zinc-200">
            <p className="text-sm font-bold text-[#0D7A47]">
              AKE Enterprise Financial Statement
            </p>
            <p className="text-xs text-zinc-500">
              Period: {startDate || "All Time"} → {endDate || "Present"} ·
              Generated {new Date().toLocaleDateString()}
            </p>
          </div>

          {/* Owner's Simple Business Summary (Plus / Minus) */}
          <div className="gsap-bento-card bento-card p-4 sm:p-6 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 sm:pb-4 border-b border-zinc-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[13.5px] sm:text-[15.5px] font-semibold text-zinc-900 leading-tight truncate">
                    Owner&apos;s Simple Business Summary (Plus / Minus)
                  </h2>
                  <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                    At-a-glance purchases, sales, stock, dues &amp; cash flow breakdown
                  </p>
                </div>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5 text-[12.5px] sm:text-sm">
              <div className="flex items-center justify-between gap-3 border-b border-zinc-100/80 pb-2">
                <dt className="text-zinc-600">Total Purchases (Bought)</dt>
                <dd className="shrink-0 font-semibold text-zinc-900 tabular-nums">
                  {formatCurrency(totalPurchaseCostAll)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-zinc-100/80 pb-2">
                <dt className="text-zinc-600">Total Sales (Sold)</dt>
                <dd className="shrink-0 font-semibold text-zinc-900 tabular-nums">
                  {formatCurrency(netSales)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-zinc-100/80 pb-2">
                <dt className="text-zinc-600">Available Stock Value (+)</dt>
                <dd className="shrink-0 font-semibold text-[#0D7A47] tabular-nums">
                  +{formatCurrency(totalStockVal)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-zinc-100/80 pb-2">
                <dt className="text-zinc-600">Customer Due / Receivable (+)</dt>
                <dd className="shrink-0 font-semibold text-[#0D7A47] tabular-nums">
                  +{formatCurrency(totalCustomerDueAll)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-zinc-100/80 pb-2">
                <dt className="text-zinc-600">Supplier Due / Payable (−)</dt>
                <dd className="shrink-0 font-semibold text-rose-600 tabular-nums">
                  -{formatCurrency(totalSupplierDueAll)}
                </dd>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100/80 pb-2">
                <dt className="text-zinc-700 font-medium">
                  Simple Net Cash Flow{" "}
                  <span className="text-[11px] font-normal text-zinc-400">
                    (Collected {formatCurrency(totalCollectedAll)} − Paid to Suppliers{" "}
                    {formatCurrency(supplierPaidAll)})
                  </span>
                </dt>
                <dd
                  className={`shrink-0 font-bold tabular-nums ${
                    simpleNetCashFlow >= 0 ? "text-[#0D7A47]" : "text-rose-600"
                  }`}
                >
                  {formatCurrency(simpleNetCashFlow)}
                </dd>
              </div>

              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 ${
                  netBusinessPosition >= 0 ? "bg-[#F4FBF7]" : "bg-rose-50"
                }`}
              >
                <dt
                  className={`font-semibold ${
                    netBusinessPosition >= 0 ? "text-[#0D7A47]" : "text-rose-700"
                  }`}
                >
                  Net Position (Sales + Customer Due − Purchases − Supplier Due)
                </dt>
                <dd
                  className={`shrink-0 text-sm sm:text-base font-bold tabular-nums ${
                    netBusinessPosition >= 0 ? "text-[#0D7A47]" : "text-rose-700"
                  }`}
                >
                  {formatCurrency(netBusinessPosition)}
                </dd>
              </div>
            </dl>

            <p className="mt-3 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-[11.5px] sm:text-xs text-zinc-600">
              Note: Unsold stock ({formatCurrency(totalStockVal)}) is still in
              inventory, so true sales profit is{" "}
              <strong
                className={
                  netProfit >= 0 ? "text-[#0D7A47]" : "text-rose-700"
                }
              >
                Net Sales − COGS = {formatCurrency(netProfit)}
              </strong>
              .
            </p>
          </div>

          {/* KPI Row (3 Balanced Cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5 print:grid-cols-3 print:gap-3">
            <div
              className={`gsap-bento-card rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-5 text-white print:shadow-none print:border print:border-zinc-300 print:text-zinc-900 ${
                netProfit < 0
                  ? "bg-gradient-to-br from-rose-600 to-red-700 shadow-[0_10px_24px_rgba(225,29,72,0.24)]"
                  : "bg-gradient-to-br from-[#0A7843] to-[#086336] shadow-[0_10px_24px_rgba(13,122,71,0.22)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-medium text-white/90 print:text-zinc-500">
                  {netProfit < 0 ? "Net Loss" : "Net Profit"}
                </p>
                {netProfit < 0 && (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
                    LOSS
                  </span>
                )}
              </div>
              <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[28px] font-bold">
                <AnimatedNumber
                  value={Math.abs(netProfit)}
                  decimals={2}
                  prefix={netProfit < 0 ? "-৳" : "৳"}
                />
              </div>
              <p className="mt-1.5 sm:mt-2 text-[10.5px] sm:text-[11.5px] text-white/90 print:text-zinc-500">
                Net margin: {netMargin.toFixed(1)}% · Gross profit{" "}
                {formatCurrency(grossProfit)}
              </p>
            </div>

            <div className="gsap-bento-card bento-card p-3.5 sm:p-5 print:shadow-none">
              <p className="text-[11px] sm:text-xs font-medium text-zinc-400">
                Net Sales Revenue
              </p>
              <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[28px] font-bold text-zinc-900">
                <AnimatedNumber
                  value={
                    pnl?.summary.netSales ?? summary?.sales.totalRevenue ?? 0
                  }
                  decimals={2}
                  prefix="৳"
                  mutedDecimals
                />
              </div>
              <p className="mt-1.5 sm:mt-2 text-[10.5px] sm:text-[11.5px] text-zinc-400">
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

            <div className="gsap-bento-card bento-card p-3.5 sm:p-5 print:shadow-none">
              <p className="text-[11px] sm:text-xs font-medium text-zinc-400">
                Available Stock Valuation
              </p>
              <div className="mt-1.5 sm:mt-2 text-[19px] sm:text-[28px] font-bold text-zinc-900">
                <AnimatedNumber
                  value={summary?.stock.totalStockValuation ?? 0}
                  decimals={2}
                  prefix="৳"
                  mutedDecimals
                />
              </div>
              <p className="mt-1.5 sm:mt-2 text-[10.5px] sm:text-[11.5px] text-zinc-400">
                {summary?.stock.totalAvailableUnits ?? 0} total units in stock
              </p>
            </div>
          </div>

          {/* Receivables vs Payables Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5 print:grid-cols-2 print:gap-3">
            <div className="gsap-bento-card bento-card p-3.5 sm:p-5 flex items-center justify-between gap-3 print:shadow-none">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-zinc-400">
                  Total Customer Due (Receivables)
                </p>
                <div className="mt-1 text-[19px] sm:text-[24px] font-bold text-[#0D7A47]">
                  <AnimatedNumber
                    value={summary?.sales.totalCustomerDue ?? 0}
                    decimals={2}
                    prefix="৳"
                    mutedDecimals
                  />
                </div>
              </div>
              <span className="rounded-full bg-[#E7F4ED] px-2.5 py-1 text-[10.5px] font-semibold text-[#0D7A47]">
                Inflow Owed
              </span>
            </div>

            <div className="gsap-bento-card bento-card p-3.5 sm:p-5 flex items-center justify-between gap-3 print:shadow-none">
              <div>
                <p className="text-[11px] sm:text-xs font-medium text-zinc-400">
                  Total Supplier Due (Payables)
                </p>
                <div className="mt-1 text-[19px] sm:text-[24px] font-bold text-amber-600">
                  <AnimatedNumber
                    value={summary?.purchases.totalSupplierDue ?? 0}
                    decimals={2}
                    prefix="৳"
                    mutedDecimals
                  />
                </div>
              </div>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-semibold text-amber-700">
                Outflow Owed
              </span>
            </div>
          </div>

          {/* Period Filter Bar */}
          <div className="gsap-bento-card bento-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <DateRangeFilter value={dateRange} onChange={setDateRange} />
            <span className="text-[11px] font-medium text-zinc-400">
              {startDate || endDate
                ? `${startDate || "Start"} → ${endDate || "Today"}`
                : "Showing all-time figures"}
            </span>
          </div>

          {/* P&L Statement + Cashflow & Stock Valuation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 print:grid-cols-2 print:gap-3">
            <div className="gsap-bento-card bento-card p-4 sm:p-6 lg:col-span-6 print:shadow-none">
              <div className="flex items-center justify-between gap-2 pb-3.5 sm:pb-4 border-b border-zinc-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[13.5px] sm:text-[15.5px] font-semibold text-zinc-900 leading-tight truncate">
                      Profit &amp; Loss Statement
                    </h2>
                    <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                      {startDate || "All Time"} → {endDate || "Present"}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-[#E7F4ED] px-2.5 py-1 text-[10.5px] sm:text-[11px] font-semibold text-[#0D7A47] tabular-nums">
                  Gross Margin {grossMargin.toFixed(1)}%
                </span>
              </div>

              <dl className="mt-3.5 sm:mt-4 space-y-2.5 sm:space-y-3 text-[12.5px] sm:text-sm">
                {loading && !pnl ? (
                  <ListRowsSkeleton count={6} />
                ) : (
                  <>
                {[
                  ["Gross Sales", pnl?.summary.totalGrossSales ?? 0, false],
                  ["Net Sales", netSales, true],
                  ["Less: Cost of Goods Sold (COGS)", -cogs, false],
                ].map(([label, val, emphasize]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between gap-3 border-b border-zinc-100/80 pb-2"
                  >
                    <dt
                      className={`min-w-0 ${
                        emphasize
                          ? "font-medium text-zinc-800"
                          : "text-zinc-500"
                      }`}
                    >
                      {label}
                    </dt>
                    <dd
                      className={`shrink-0 whitespace-nowrap tabular-nums ${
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
                <div
                  className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 ${
                    netProfit < 0 ? "bg-rose-50" : "bg-[#F4FBF7]"
                  }`}
                >
                  <dt
                    className={`font-semibold ${
                      netProfit < 0 ? "text-rose-700" : "text-[#0D7A47]"
                    }`}
                  >
                    {netProfit < 0 ? "Net Loss" : "Net Profit"}
                  </dt>
                  <dd
                    className={`shrink-0 whitespace-nowrap text-sm sm:text-base font-bold tabular-nums ${
                      netProfit >= 0 ? "text-[#0D7A47]" : "text-rose-700"
                    }`}
                  >
                    {formatCurrency(netProfit)}
                  </dd>
                </div>
                  </>
                )}
              </dl>
            </div>

            <div className="gsap-bento-card bento-card p-4 sm:p-6 lg:col-span-6 space-y-4 sm:space-y-5 print:shadow-none">
              <div className="flex items-center gap-2.5 pb-3.5 sm:pb-4 border-b border-zinc-100">
                <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F6F8] text-zinc-700">
                  <Layers className="h-4 w-4 text-[#0D7A47]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[13.5px] sm:text-[15.5px] font-semibold text-zinc-900 leading-tight truncate">
                    Cashflow &amp; Stock Valuation
                  </h2>
                  <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                    All-time receivables, procurement &amp; inventory value
                  </p>
                </div>
              </div>

              <div className="space-y-3.5 sm:space-y-4">
                <div className="rounded-2xl bg-[#F8F9FA] p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] sm:text-xs">
                    <span className="font-medium text-zinc-600 truncate">
                      Sales Collection Rate ({summary?.sales.totalInvoices ?? 0}{" "}
                      invoices)
                    </span>
                    <span className="shrink-0 font-semibold text-[#0D7A47] tabular-nums">
                      {collectionRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className="h-full rounded-full bg-[#0D7A47] transition-all duration-500"
                      style={{ width: `${collectionRate}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 tabular-nums">
                    <span>Collected: {formatCurrency(totalCollectedAll)}</span>
                    <span>
                      Due: {formatCurrency(summary?.sales.totalCustomerDue ?? 0)}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F8F9FA] p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] sm:text-xs">
                    <span className="font-medium text-zinc-600 truncate">
                      Stock Split ({summary?.stock.totalAvailableUnits ?? 0}{" "}
                      units)
                    </span>
                    <span className="shrink-0 font-semibold text-zinc-800 tabular-nums">
                      {formatCurrency(totalStockVal)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className="h-full rounded-full bg-[#0D7A47] transition-all duration-500"
                      style={{ width: "100%" }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 tabular-nums">
                    <span>
                      Available Units: {summary?.stock.totalAvailableUnits ?? 0}
                    </span>
                    <span>Total Value: {formatCurrency(totalStockVal)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#F8F9FA] p-3 sm:p-3.5">
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-zinc-400">
                      Total Purchases
                    </p>
                    <p className="mt-1 text-[15px] sm:text-lg font-bold text-zinc-900 tabular-nums">
                      {summary?.purchases.totalPurchases ?? 0} orders
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F8F9FA] p-3 sm:p-3.5">
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-zinc-400">
                      Total Purchase Cost
                    </p>
                    <p className="mt-1 text-[15px] sm:text-lg font-bold text-zinc-900 tabular-nums truncate">
                      {formatCurrency(summary?.purchases.totalPurchaseCost ?? 0)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
    </AppShell>
  );
}
