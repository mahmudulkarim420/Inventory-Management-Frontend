"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import {
  DashboardReportSummary,
  InventoryUnit,
  ProfitLossReport,
  PurchaseOrder,
  SaleInvoice,
  Supplier,
  inventoryService,
  purchaseService,
  reportService,
  saleService,
  supplierService,
} from "@/services/backend";
import {
  InventoryHistoryItem,
  MonthlyBarDatum,
  SideSectionId,
  StockFlowPoint,
  StockMovementStatus,
  SupplierProfile,
} from "@/types/inventory";
import { SideRail } from "@/components/layout/SideRail";
import { AuthGuard, useAuth } from "@/components/auth/AuthGuard";
import { DashboardHeader } from "@/components/layout/DashboardHeader";
import {
  DateRangeFilter,
  DateRangeValue,
  getPresetDateRange,
  toDateRangeBounds,
} from "@/components/ui/DateRangeFilter";
import { StockValuationCard } from "@/components/dashboard/StockValuationCard";
import { WeeklyRestockCard } from "@/components/dashboard/WeeklyRestockCard";
import { StockMovementCard } from "@/components/dashboard/StockMovementCard";
import { StockTargetCard } from "@/components/dashboard/StockTargetCard";
import { PendingRestockCard } from "@/components/dashboard/PendingRestockCard";
import { InventoryHistoryCard } from "@/components/dashboard/InventoryHistoryCard";
import {
  buildQueryCacheKey,
  getQueryCache,
  setQueryCache,
} from "@/lib/api";
import { DashboardRouteSkeleton } from "@/components/ui/Skeleton";

const AVATAR_STYLES = [
  { bgGradient: "from-amber-200 to-orange-300", accentColor: "#B45309" },
  { bgGradient: "from-emerald-200 to-teal-300", accentColor: "#047857" },
  { bgGradient: "from-sky-200 to-indigo-200", accentColor: "#1D4ED8" },
  { bgGradient: "from-stone-200 to-zinc-300", accentColor: "#3F3F46" },
];

const MONTH_SHORT = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

function formatBdt(amount: number): string {
  return Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function mapUnitToHistoryItem(u: InventoryUnit): InventoryHistoryItem {
  const statusMap: Record<string, StockMovementStatus> = {
    AVAILABLE: "Available",
    SOLD: "Sold",
    DAMAGED: "Damaged",
  };
  const dt = new Date(u.createdAt);
  const qty = Math.max(0, Number(u.quantity ?? 0));
  const unitLabel = u.unit || u.product?.unit || "PCS";
  const effectiveQty = qty > 0 ? qty : 1;
  return {
    id: u.id,
    sku: `${qty} ${unitLabel}`,
    name: u.product?.name || "Inventory Item",
    category: "electronics",
    deltaPercent: "+STOCK",
    date: dt.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    time: `${qty} ${unitLabel}`,
    status: statusMap[u.status] ?? "In Stock",
    quantity: qty,
    valueUsd: (Number(u.purchasePrice) || 0) * effectiveQty,
    warehouse: u.product?.category || "Hardware",
  };
}

function mapSuppliers(list: Supplier[]): SupplierProfile[] {
  return list.map((s, idx) => {
    const style = AVATAR_STYLES[idx % AVATAR_STYLES.length];
    const words = s.name.trim().split(/\s+/);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : s.name.slice(0, 2).toUpperCase();
    return {
      id: s.id,
      name: s.name,
      category: s.phone,
      leadTime: s.address || "Active Vendor",
      initials,
      bgGradient: style.bgGradient,
      accentColor: style.accentColor,
    };
  });
}

function buildMovementCharts(
  purchases: PurchaseOrder[],
  sales: SaleInvoice[]
): {
  monthlyData: MonthlyBarDatum[];
  annualData: MonthlyBarDatum[];
  inboundSeries: StockFlowPoint[];
  outboundSeries: StockFlowPoint[];
} {
  const now = new Date();
  const buckets: {
    key: string;
    label: string;
    inUnits: number;
    outUnits: number;
    salesAmount: number;
    salesCollectedAmount: number;
    purchaseAmount: number;
  }[] = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      key,
      label: MONTH_SHORT[d.getUTCMonth()],
      inUnits: 0,
      outUnits: 0,
      salesAmount: 0,
      salesCollectedAmount: 0,
      purchaseAmount: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  const yearTotals = new Map<number, { inUnits: number; outUnits: number }>();

  for (const p of purchases) {
    const dt = new Date(p.purchaseDate);
    if (Number.isNaN(dt.getTime())) continue;
    const unitCount = p._count?.items ?? p.items?.length ?? 1;
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const b = bucketMap.get(key);
    if (b) {
      b.inUnits += unitCount;
      b.purchaseAmount += Number(p.totalAmount) || 0;
    }
    const y = dt.getUTCFullYear();
    const curr = yearTotals.get(y) ?? { inUnits: 0, outUnits: 0 };
    curr.inUnits += unitCount;
    yearTotals.set(y, curr);
  }

  for (const s of sales) {
    const dt = new Date(s.saleDate);
    if (Number.isNaN(dt.getTime())) continue;
    const unitCount = s._count?.items ?? s.items?.length ?? 1;
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const b = bucketMap.get(key);
    if (b) {
      b.outUnits += unitCount;
      b.salesAmount += Number(s.totalAmount) || 0;
      b.salesCollectedAmount += Number(s.paidAmount) || 0;
    }
    const y = dt.getUTCFullYear();
    const curr = yearTotals.get(y) ?? { inUnits: 0, outUnits: 0 };
    curr.outUnits += unitCount;
    yearTotals.set(y, curr);
  }

  const monthlyTotals = buckets.map((b) => b.inUnits + b.outUnits);
  const maxMonthlyUnits = Math.max(10, ...monthlyTotals);
  const lastActiveMonthIdx = buckets.reduce(
    (best, b, i) => (b.inUnits + b.outUnits > 0 ? i : best),
    buckets.length - 1
  );

  const monthlyData: MonthlyBarDatum[] = buckets.map((b, idx) => {
    const total = b.inUnits + b.outUnits;
    const delta =
      total > 0 ? `+${b.inUnits} IN · ${b.outUnits} OUT` : "0 units";
    return {
      label: b.label,
      units: total,
      maxScale: Math.ceil(maxMonthlyUnits * 1.15),
      deltaPercent: delta,
      highlighted: idx === lastActiveMonthIdx,
    };
  });

  // Only include years with real activity (fallback to current year if empty)
  const actualYears = Array.from(yearTotals.keys()).sort((a, b) => a - b);
  const years = actualYears.length > 0 ? actualYears : [now.getUTCFullYear()];
  const maxYearUnits = Math.max(
    10,
    ...years.map((y) => {
      const entry = yearTotals.get(y);
      return entry ? entry.inUnits + entry.outUnits : 0;
    })
  );
  const lastActiveYearIdx = years.reduce((best, y, i) => {
    const entry = yearTotals.get(y);
    return entry && entry.inUnits + entry.outUnits > 0 ? i : best;
  }, years.length - 1);

  const annualData: MonthlyBarDatum[] = years.map((y, idx) => {
    const entry = yearTotals.get(y) ?? { inUnits: 0, outUnits: 0 };
    const total = entry.inUnits + entry.outUnits;
    return {
      label: String(y),
      units: total,
      maxScale: Math.ceil(maxYearUnits * 1.15),
      deltaPercent:
        total > 0 ? `+${entry.inUnits} IN · ${entry.outUnits} OUT` : "0 units",
      highlighted: idx === lastActiveYearIdx,
    };
  });

  const inboundSeries: StockFlowPoint[] = buckets.map((b) => ({
    label: b.label,
    value: b.salesAmount,
  }));
  const outboundSeries: StockFlowPoint[] = buckets.map((b) => ({
    label: b.label,
    value: b.purchaseAmount,
  }));

  return { monthlyData, annualData, inboundSeries, outboundSeries };
}

interface DashboardCacheEntry {
  liveReport: DashboardReportSummary | null;
  profitLossReport: ProfitLossReport | null;
  inventoryUnits: InventoryUnit[];
  suppliers: SupplierProfile[];
  purchases: PurchaseOrder[];
  sales: SaleInvoice[];
}

let hasAnimatedDashboard = false;

export function InventoryDashboard() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [activeSideSection, setActiveSideSection] =
    useState<SideSectionId>("overview");
  const [dateRange, setDateRange] = useState<DateRangeValue>(() =>
    getPresetDateRange("today")
  );
  const isAllTime = !dateRange.startDate && !dateRange.endDate;

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("dashboard", {
        startDate: dateRange.startDate || undefined,
        endDate: dateRange.endDate || undefined,
      }),
    [dateRange.startDate, dateRange.endDate]
  );

  const initialCache = getQueryCache<DashboardCacheEntry>(cacheKey);

  const [dataLoading, setDataLoading] = useState(() => !initialCache);
  const [liveReport, setLiveReport] = useState<DashboardReportSummary | null>(
    () => initialCache?.liveReport ?? null
  );
  const [profitLossReport, setProfitLossReport] =
    useState<ProfitLossReport | null>(
      () => initialCache?.profitLossReport ?? null
    );
  const [inventoryUnits, setInventoryUnits] = useState<InventoryUnit[]>(
    () => initialCache?.inventoryUnits ?? []
  );
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>(
    () => initialCache?.suppliers ?? []
  );
  const [purchases, setPurchases] = useState<PurchaseOrder[]>(
    () => initialCache?.purchases ?? []
  );
  const [sales, setSales] = useState<SaleInvoice[]>(
    () => initialCache?.sales ?? []
  );

  const rootRef = useRef<HTMLDivElement>(null);

  const userName = useMemo(() => {
    const raw = user?.name || user?.email?.split("@")[0] || "Owner";
    return raw.trim().split(/\s+/)[0] || "Owner";
  }, [user]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    const { startIso, endIso } = toDateRangeBounds(
      dateRange.startDate,
      dateRange.endDate
    );
    const bounds = { startDate: startIso, endDate: endIso };
    const cached = getQueryCache<DashboardCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setLiveReport(cached.liveReport);
        setProfitLossReport(cached.profitLossReport);
        setInventoryUnits(cached.inventoryUnits);
        setSuppliers(cached.suppliers);
        setPurchases(cached.purchases);
        setSales(cached.sales);
        setDataLoading(false);
      });
    }

    Promise.allSettled([
      reportService.getDashboard(),
      reportService.getProfitLoss(bounds.startDate, bounds.endDate),
      inventoryService.getAll({ limit: 100 }),
      supplierService.getAll({ limit: 100 }),
      purchaseService.getAll({ ...bounds, limit: 100 }),
      saleService.getAll({ ...bounds, limit: 100 }),
    ]).then((results) => {
      if (!active) return;
      const [dashRes, plRes, invRes, supRes, purRes, saleRes] = results;

      const nextLive =
        dashRes.status === "fulfilled" && dashRes.value.data
          ? dashRes.value.data
          : null;
      const nextPl =
        plRes.status === "fulfilled" && plRes.value.data
          ? plRes.value.data
          : null;
      const nextInv =
        invRes.status === "fulfilled" && Array.isArray(invRes.value.data)
          ? invRes.value.data
          : [];
      const nextSup =
        supRes.status === "fulfilled" && Array.isArray(supRes.value.data)
          ? mapSuppliers(supRes.value.data)
          : [];
      const nextPur =
        purRes.status === "fulfilled" && Array.isArray(purRes.value.data)
          ? purRes.value.data
          : [];
      const nextSales =
        saleRes.status === "fulfilled" && Array.isArray(saleRes.value.data)
          ? saleRes.value.data
          : [];

      if (nextLive) setLiveReport(nextLive);
      if (nextPl) setProfitLossReport(nextPl);
      if (invRes.status === "fulfilled") setInventoryUnits(nextInv);
      if (supRes.status === "fulfilled") setSuppliers(nextSup);
      if (purRes.status === "fulfilled") setPurchases(nextPur);
      if (saleRes.status === "fulfilled") setSales(nextSales);
      setQueryCache<DashboardCacheEntry>(cacheKey, {
        liveReport: nextLive,
        profitLossReport: nextPl,
        inventoryUnits: nextInv,
        suppliers: nextSup,
        purchases: nextPur,
        sales: nextSales,
      });
      setDataLoading(false);
    });

    return () => {
      active = false;
    };
  }, [authLoading, user, dateRange.startDate, dateRange.endDate, cacheKey]);

  // Subtle GPU transform entrance (keeps opacity: 1 from frame 1 for instant LCP and zero CLS)
  useEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const isFirst = !hasAnimatedDashboard;
    hasAnimatedDashboard = true;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".gsap-bento-card",
        { y: isFirst ? 10 : 5 },
        {
          y: 0,
          duration: 0.24,
          stagger: 0.02,
          ease: "power2.out",
          clearProps: "transform",
        }
      );
    }, rootRef);

    return () => ctx.revert();
  }, []);

  // Subtle card wave pulse when switching date ranges
  const isFirstRangeRef = useRef(true);
  useEffect(() => {
    if (isFirstRangeRef.current) {
      isFirstRangeRef.current = false;
      return;
    }
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".gsap-bento-card",
        { scale: 0.992, y: 4 },
        {
          scale: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.04,
          ease: "power2.out",
          clearProps: "transform",
        }
      );
    }, rootRef);

    return () => ctx.revert();
  }, [dateRange.startDate, dateRange.endDate]);

  const allHistoryItems = useMemo(
    () => inventoryUnits.map(mapUnitToHistoryItem),
    [inventoryUnits]
  );

  const recentHistoryItems = useMemo(
    () => allHistoryItems.slice(0, 6),
    [allHistoryItems]
  );

  const { monthlyData, annualData, inboundSeries, outboundSeries } = useMemo(
    () => buildMovementCharts(purchases, sales),
    [purchases, sales]
  );

  const availableStock = useMemo(
    () => inventoryUnits.filter((u) => u.status === "AVAILABLE"),
    [inventoryUnits]
  );
  const computedAvailableCount = useMemo(
    () =>
      availableStock.reduce(
        (sum, u) => sum + Math.max(0, Number(u.quantity ?? 1)),
        0
      ),
    [availableStock]
  );
  const computedValuation = useMemo(
    () =>
      availableStock.reduce(
        (sum, u) =>
          sum +
          (Number(u.purchasePrice) || 0) *
            Math.max(0, Number(u.quantity ?? 1)),
        0
      ),
    [availableStock]
  );

  const totalValuation = liveReport
    ? liveReport.stock.totalStockValuation
    : computedValuation;
  const availableUnits = liveReport
    ? liveReport.stock.totalAvailableUnits
    : computedAvailableCount;

  // Period-aware Sales & Purchases metrics
  const periodSalesRevenue = useMemo(
    () => sales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0),
    [sales]
  );
  const periodSalesCollected = useMemo(
    () => sales.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0),
    [sales]
  );
  const periodCustomerDue = useMemo(
    () => sales.reduce((sum, s) => sum + (Number(s.dueAmount) || 0), 0),
    [sales]
  );
  const periodPurchaseCost = useMemo(
    () => purchases.reduce((sum, p) => sum + (Number(p.totalAmount) || 0), 0),
    [purchases]
  );
  const dueInvoiceCount = useMemo(
    () => sales.filter((s) => (Number(s.dueAmount) || 0) > 0).length,
    [sales]
  );

  const salesCollected =
    isAllTime && liveReport
      ? liveReport.sales.totalCollected
      : periodSalesCollected;

  const invoiceCount =
    isAllTime && liveReport
      ? liveReport.sales.totalInvoices
      : sales.length;
  const invoicesBadge = `${invoiceCount} ${
    invoiceCount === 1 ? "Invoice" : "Invoices"
  }`;

  const salesRevenue =
    isAllTime && liveReport
      ? liveReport.sales.totalRevenue
      : periodSalesRevenue;

  const purchaseCost =
    isAllTime && liveReport
      ? liveReport.purchases.totalPurchaseCost
      : periodPurchaseCost;

  const customerDue =
    isAllTime && liveReport
      ? liveReport.sales.totalCustomerDue
      : periodCustomerDue;

  const supplierDue =
    liveReport?.purchases.totalSupplierDue !== undefined
      ? liveReport.purchases.totalSupplierDue
      : purchases.reduce(
          (sum, p) =>
            sum +
            Number(
              p.dueAmount ??
                Math.max(
                  0,
                  Number(p.totalAmount || 0) - Number(p.paidAmount || 0)
                )
            ),
          0
        );

  const periodCogs = profitLossReport?.summary.costOfGoodsSold ?? 0;
  const periodExpenses =
    profitLossReport?.summary.totalExpenses ??
    (isAllTime && liveReport ? liveReport.expenses.totalExpenses : 0);
  const periodNetProfit =
    profitLossReport?.summary.netProfit ??
    salesRevenue - periodCogs - periodExpenses;
  const purchaseOrderCount =
    isAllTime && liveReport
      ? liveReport.purchases.totalPurchases
      : purchases.length;

  const ownerProfitSecondary = useMemo(() => {
    if (profitLossReport) {
      const np = profitLossReport.summary.netProfit;
      const npText = np < 0 ? `-৳${formatBdt(Math.abs(np))}` : `৳${formatBdt(np)}`;
      return `Net ${np < 0 ? "Loss" : "Profit"} ${npText} · Expenses ৳${formatBdt(profitLossReport.summary.totalExpenses)}`;
    }
    if (liveReport) {
      return `Operating Expenses ৳${formatBdt(liveReport.expenses.totalExpenses)}`;
    }
    return undefined;
  }, [profitLossReport, liveReport]);

  const showDashboardSkeleton =
    dataLoading && !liveReport && !profitLossReport && inventoryUnits.length === 0 && recentHistoryItems.length === 0;

  if (showDashboardSkeleton) {
    return (
      <AuthGuard>
        <DashboardRouteSkeleton />
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <div className="flex-1 w-full overflow-x-hidden bg-[#F5F6F8] print:bg-white">
        <div
          ref={rootRef}
          className="flex-1 w-full flex flex-col px-3 pb-24 sm:px-6 sm:pb-5 lg:px-8 lg:pb-6 print:p-0"
        >
          {/* Greeting + Controls Row aligned with Bento Grid */}
          <div className="mt-5 flex items-center gap-5">
            <div
              className="hidden lg:block w-[52px] shrink-0"
              aria-hidden="true"
            />
            <div className="flex-1 space-y-3">
              <DashboardHeader userName={userName} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <DateRangeFilter value={dateRange} onChange={setDateRange} />
              </div>
            </div>
          </div>

          {/* Main Workspace: Left Floating Dock + Full-Screen Asymmetric Bento Grid */}
          <div className="mt-5 flex-1 flex items-stretch gap-5">
            <SideRail
              activeSection={activeSideSection}
              onSelectSection={setActiveSideSection}
            />

            <main className="flex-1 space-y-5">
              {/* At-a-Glance Daily/Period Profit & Loss Overview */}
              <section className="gsap-bento-card bento-card p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] sm:text-[16px] font-semibold text-zinc-900">
                      Profit &amp; Loss Overview
                    </h2>
                    <p className="text-[11.5px] text-zinc-400">
                      {isAllTime
                        ? "All-time financial summary"
                        : dateRange.startDate === dateRange.endDate
                          ? `Summary for ${dateRange.startDate}`
                          : `Summary for ${dateRange.startDate || "Start"} → ${dateRange.endDate || "Today"}`}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F5F6F8] px-3 py-1 text-[11px] font-semibold text-zinc-600 tabular-nums">
                    {invoiceCount} {invoiceCount === 1 ? "sale" : "sales"} ·{" "}
                    {purchaseOrderCount}{" "}
                    {purchaseOrderCount === 1 ? "purchase" : "purchases"}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 tabular-nums">
                  <div className="rounded-2xl bg-[#F7F8FA] p-3 border border-zinc-200/60">
                    <p className="text-[11px] font-medium text-zinc-500">
                      Purchases (কেনা)
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-zinc-900">
                      ৳{formatBdt(purchaseCost)}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-zinc-400">
                      {purchaseOrderCount}{" "}
                      {purchaseOrderCount === 1 ? "order" : "orders"}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F7F8FA] p-3 border border-zinc-200/60">
                    <p className="text-[11px] font-medium text-zinc-500">
                      Sales (বিক্রি)
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-[#0D7A47]">
                      ৳{formatBdt(salesRevenue)}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-zinc-400">
                      {invoiceCount}{" "}
                      {invoiceCount === 1 ? "invoice" : "invoices"}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F7F8FA] p-3 border border-zinc-200/60">
                    <p className="text-[11px] font-medium text-zinc-500">
                      COGS (বিক্রীত পণ্যের খরচ)
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-zinc-800">
                      -৳{formatBdt(periodCogs)}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-zinc-400">
                      Cost of sold items
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F7F8FA] p-3 border border-zinc-200/60">
                    <p className="text-[11px] font-medium text-zinc-500">
                      Operating Expenses (খরচ)
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-rose-600">
                      -৳{formatBdt(periodExpenses)}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-zinc-400">
                      Period overhead
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F4FBF7] p-3 border border-emerald-200/70">
                    <p className="text-[11px] font-medium text-[#0D7A47]">
                      Customer Due (পাবো)
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-[#0D7A47]">
                      +৳{formatBdt(customerDue)}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-emerald-700/80">
                      Receivable
                    </p>
                  </div>

                  <div className="rounded-2xl bg-amber-50/70 p-3 border border-amber-200/70">
                    <p className="text-[11px] font-medium text-amber-800">
                      Supplier Due (দেবো)
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-amber-700">
                      -৳{formatBdt(supplierDue)}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-amber-700/80">
                      Payable
                    </p>
                  </div>
                </div>

                {/* Bottom Highlight Banner — Final Net Result */}
                <div
                  className={`rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-white ${
                    periodNetProfit < 0
                      ? "bg-gradient-to-r from-rose-600 to-red-700"
                      : "bg-gradient-to-r from-[#0A7843] to-[#086336]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider">
                      {periodNetProfit < 0 ? "Net Loss" : "Net Profit"}
                    </span>
                    <span className="text-xs text-white/90">
                      Sales − COGS − Operating Expenses
                    </span>
                  </div>
                  <span className="text-[17px] sm:text-[19px] font-bold tabular-nums">
                    {periodNetProfit < 0
                      ? `LOSS: -৳${formatBdt(Math.abs(periodNetProfit))}`
                      : `PROFIT: +৳${formatBdt(periodNetProfit)}`}
                  </span>
                </div>
              </section>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(280px,1fr)_minmax(0,1.65fr)_minmax(290px,1fr)] gap-5">
              {/* Column 1: Stock Valuation + Sales Collected */}
              <div className="flex flex-col gap-5">
                <StockValuationCard
                  totalValuation={totalValuation}
                  availableUnits={availableUnits}
                  onInspect={() => router.push("/inventory")}
                />
                <WeeklyRestockCard
                  label="Sales Collected"
                  value={salesCollected}
                  prefix="৳"
                  decimals={2}
                  badgeText={invoicesBadge}
                  secondaryText={ownerProfitSecondary}
                />
              </div>

              {/* Column 2: Stock Movement Rectangular Bar Chart */}
              <div className="md:col-span-1 xl:col-span-1">
                <StockMovementCard
                  monthlyData={monthlyData}
                  annualData={annualData}
                  onInspect={() => router.push("/reports")}
                />
              </div>

              {/* Column 3 (spans 2 rows on desktop): Sales & Purchases + Customer Due & Suppliers */}
              <div className="md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col gap-5">
                <StockTargetCard
                  inboundBalance={salesRevenue}
                  outboundBalance={purchaseCost}
                  inboundSeries={inboundSeries}
                  outboundSeries={outboundSeries}
                  onInspect={() => router.push("/reports")}
                />
                <PendingRestockCard
                  customerDueValue={customerDue}
                  supplierDueValue={supplierDue}
                  dueInvoiceCount={dueInvoiceCount}
                  suppliers={suppliers}
                  totalSupplierCount={suppliers.length}
                  onInspectDue={() => router.push("/payments")}
                  onInspectSupplierDue={() =>
                    router.push("/payments?tab=suppliers")
                  }
                  onInspectSuppliers={() => router.push("/suppliers")}
                />
              </div>

              {/* Bottom Wide Card (spans Columns 1 & 2): Recent Inventory Units Table */}
              <div className="md:col-span-2 xl:col-span-2">
                <InventoryHistoryCard
                  items={recentHistoryItems}
                  loading={dataLoading}
                  onInspectAll={() => router.push("/inventory")}
                />
              </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
