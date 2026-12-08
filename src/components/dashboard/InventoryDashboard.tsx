"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import {
  authService,
  DashboardReportSummary,
  ExpenseRecord,
  expenseService,
  inventoryService,
  InventoryUnit,
  PurchaseOrder,
  purchaseService,
  reportService,
  SaleInvoice,
  saleService,
  Supplier,
  supplierService,
} from "@/services/backend";
import {
  DateRangePresetId,
  InventoryHistoryItem,
  MonthlyBarDatum,
  NavTabId,
  SideSectionId,
  StockFlowPoint,
  StockMovementStatus,
  SupplierProfile,
} from "@/types/inventory";
import { TopNav } from "@/components/layout/TopNav";
import { SideRail } from "@/components/layout/SideRail";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { AuthGuard } from "@/components/auth/AuthGuard";
import {
  DASHBOARD_PERIOD_LABELS,
  DashboardHeader,
} from "@/components/layout/DashboardHeader";
import { StockValuationCard } from "@/components/dashboard/StockValuationCard";
import { WeeklyRestockCard } from "@/components/dashboard/WeeklyRestockCard";
import { StockMovementCard } from "@/components/dashboard/StockMovementCard";
import { StockTargetCard } from "@/components/dashboard/StockTargetCard";
import { PendingRestockCard } from "@/components/dashboard/PendingRestockCard";
import { InventoryHistoryCard } from "@/components/dashboard/InventoryHistoryCard";
import { AddItemModal } from "@/components/dashboard/AddItemModal";
import { QuickSearchModal } from "@/components/dashboard/QuickSearchModal";
import { useToast } from "@/components/ui/ToastProvider";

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

function getPeriodBounds(preset: DateRangePresetId): {
  startDate?: string;
  endDate?: string;
} {
  const now = new Date();
  if (preset === "all") return {};
  const endDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  ).toISOString();

  if (preset === "last-30") {
    const start = new Date(now.getTime() - 29 * 86400000);
    return {
      startDate: new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), 0, 0, 0, 0)
      ).toISOString(),
      endDate,
    };
  }
  if (preset === "this-month") {
    return {
      startDate: new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
      ).toISOString(),
      endDate,
    };
  }
  // this-year
  return {
    startDate: new Date(
      Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0)
    ).toISOString(),
    endDate,
  };
}

function mapUnitToHistoryItem(u: InventoryUnit): InventoryHistoryItem {
  const statusMap: Record<string, StockMovementStatus> = {
    AVAILABLE: "Available",
    SOLD: "Sold",
    DAMAGED: "Damaged",
  };
  const dt = new Date(u.createdAt);
  return {
    id: u.id,
    sku: u.serialNumber,
    name: u.product?.name || "Hardware Unit",
    category: "electronics",
    deltaPercent: u.condition === "NEW" ? "+NEW" : "USED",
    date: dt.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    time: u.condition,
    status: statusMap[u.status] ?? "In Stock",
    quantity: 1,
    valueUsd: Number(u.purchasePrice) || 0,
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
    units: number;
    salesAmount: number;
    purchaseAmount: number;
  }[] = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      key,
      label: MONTH_SHORT[d.getUTCMonth()],
      units: 0,
      salesAmount: 0,
      purchaseAmount: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  const yearTotals = new Map<number, number>();

  for (const p of purchases) {
    const dt = new Date(p.purchaseDate);
    if (Number.isNaN(dt.getTime())) continue;
    const unitCount = p._count?.items ?? p.items?.length ?? 1;
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const b = bucketMap.get(key);
    if (b) {
      b.units += unitCount;
      b.purchaseAmount += Number(p.totalAmount) || 0;
    }
    const y = dt.getUTCFullYear();
    yearTotals.set(y, (yearTotals.get(y) ?? 0) + unitCount);
  }

  for (const s of sales) {
    const dt = new Date(s.saleDate);
    if (Number.isNaN(dt.getTime())) continue;
    const unitCount = s._count?.items ?? s.items?.length ?? 1;
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const b = bucketMap.get(key);
    if (b) {
      b.units += unitCount;
      b.salesAmount += Number(s.totalAmount) || 0;
    }
    const y = dt.getUTCFullYear();
    yearTotals.set(y, (yearTotals.get(y) ?? 0) + unitCount);
  }

  const maxMonthlyUnits = Math.max(10, ...buckets.map((b) => b.units));
  const lastActiveMonthIdx = buckets.reduce(
    (best, b, i) => (b.units > 0 ? i : best),
    buckets.length - 1
  );
  const monthlyData: MonthlyBarDatum[] = buckets.map((b, idx) => {
    const prev = idx > 0 ? buckets[idx - 1].units : 0;
    let delta = `${b.units} units`;
    if (prev > 0) {
      const pct = ((b.units - prev) / prev) * 100;
      delta = `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
    } else if (b.units > 0) {
      delta = `+${b.units} units`;
    }
    return {
      label: b.label,
      units: b.units,
      maxScale: Math.ceil(maxMonthlyUnits * 1.15),
      deltaPercent: delta,
      highlighted: idx === lastActiveMonthIdx,
    };
  });

  const currentYear = now.getUTCFullYear();
  const years = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear];
  const maxYearUnits = Math.max(
    10,
    ...years.map((y) => yearTotals.get(y) ?? 0)
  );
  const lastActiveYearIdx = years.reduce(
    (best, y, i) => ((yearTotals.get(y) ?? 0) > 0 ? i : best),
    years.length - 1
  );
  const annualData: MonthlyBarDatum[] = years.map((y, idx) => {
    const units = yearTotals.get(y) ?? 0;
    return {
      label: String(y),
      units,
      maxScale: Math.ceil(maxYearUnits * 1.15),
      deltaPercent: `${units} units`,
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

export function InventoryDashboard() {
  const router = useRouter();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<NavTabId>("dashboard");
  const [activeSideSection, setActiveSideSection] =
    useState<SideSectionId>("overview");
  const [selectedRange, setSelectedRange] = useState<DateRangePresetId>("all");

  // Live backend state
  const [userName, setUserName] = useState<string>("Owner");
  const [isLiveBackend, setIsLiveBackend] = useState(false);
  const [liveReport, setLiveReport] = useState<DashboardReportSummary | null>(
    null
  );
  const [inventoryUnits, setInventoryUnits] = useState<InventoryUnit[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierProfile[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [sales, setSales] = useState<SaleInvoice[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);

  const applyDashboardResults = useCallback(
    (results: [
      PromiseSettledResult<Awaited<ReturnType<typeof authService.getMe>>>,
      PromiseSettledResult<Awaited<ReturnType<typeof reportService.getDashboard>>>,
      PromiseSettledResult<Awaited<ReturnType<typeof inventoryService.getAll>>>,
      PromiseSettledResult<Awaited<ReturnType<typeof supplierService.getAll>>>,
      PromiseSettledResult<Awaited<ReturnType<typeof purchaseService.getAll>>>,
      PromiseSettledResult<Awaited<ReturnType<typeof saleService.getAll>>>,
      PromiseSettledResult<Awaited<ReturnType<typeof expenseService.getAll>>>,
    ]) => {
      const [meRes, dashRes, invRes, supRes, purRes, saleRes, expRes] = results;

      if (meRes.status === "fulfilled" && meRes.value.data) {
        const rawName =
          meRes.value.data.name ||
          meRes.value.data.email?.split("@")[0] ||
          "Owner";
        setUserName(rawName.trim().split(" ")[0] || "Owner");
        setIsLiveBackend(true);
      }

      if (dashRes.status === "fulfilled" && dashRes.value.data) {
        setLiveReport(dashRes.value.data);
        setIsLiveBackend(true);
      }

      if (invRes.status === "fulfilled" && Array.isArray(invRes.value.data)) {
        setInventoryUnits(invRes.value.data);
        setIsLiveBackend(true);
      }

      if (supRes.status === "fulfilled" && Array.isArray(supRes.value.data)) {
        setSuppliers(mapSuppliers(supRes.value.data));
        setIsLiveBackend(true);
      }

      if (purRes.status === "fulfilled" && Array.isArray(purRes.value.data)) {
        setPurchases(purRes.value.data);
        setIsLiveBackend(true);
      }

      if (saleRes.status === "fulfilled" && Array.isArray(saleRes.value.data)) {
        setSales(saleRes.value.data);
        setIsLiveBackend(true);
      }

      if (expRes.status === "fulfilled" && Array.isArray(expRes.value.data)) {
        setExpenses(expRes.value.data);
        setIsLiveBackend(true);
      }
    },
    []
  );

  const refreshDashboard = useCallback(async () => {
    const bounds = getPeriodBounds(selectedRange);
    const results = await Promise.allSettled([
      authService.getMe(),
      reportService.getDashboard(),
      inventoryService.getAll(),
      supplierService.getAll(),
      purchaseService.getAll(bounds),
      saleService.getAll(bounds),
      expenseService.getAll(bounds),
    ]);
    applyDashboardResults(results);
  }, [selectedRange, applyDashboardResults]);

  useEffect(() => {
    let active = true;
    const bounds = getPeriodBounds(selectedRange);

    Promise.allSettled([
      authService.getMe(),
      reportService.getDashboard(),
      inventoryService.getAll(),
      supplierService.getAll(),
      purchaseService.getAll(bounds),
      saleService.getAll(bounds),
      expenseService.getAll(bounds),
    ]).then((results) => {
      if (!active) return;
      applyDashboardResults(results);
    });

    return () => {
      active = false;
    };
  }, [selectedRange, applyDashboardResults]);

  // Coordinated GSAP Entrance Choreography on initial mount
  useEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

      tl.from(".gsap-nav", {
        y: -16,
        opacity: 0,
        duration: 0.52,
      })
        .from(
          ".gsap-header",
          {
            y: 14,
            opacity: 0,
            duration: 0.45,
          },
          "-=0.3"
        )
        .from(
          ".gsap-rail-pill",
          {
            x: -18,
            opacity: 0,
            duration: 0.45,
            stagger: 0.08,
          },
          "-=0.32"
        )
        .from(
          ".gsap-bento-card",
          {
            y: 22,
            opacity: 0,
            scale: 0.985,
            duration: 0.55,
            stagger: 0.065,
            clearProps: "transform",
          },
          "-=0.35"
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
  }, [selectedRange]);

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

  // Stock Valuation (OWNER report or computed directly from inventoryUnits for STAFF)
  const availableStock = useMemo(
    () => inventoryUnits.filter((u) => u.status === "AVAILABLE"),
    [inventoryUnits]
  );
  const computedNewUnits = useMemo(
    () => availableStock.filter((u) => u.condition === "NEW").length,
    [availableStock]
  );
  const computedUsedUnits = useMemo(
    () => availableStock.filter((u) => u.condition === "USED").length,
    [availableStock]
  );
  const computedValuation = useMemo(
    () =>
      availableStock.reduce(
        (sum, u) => sum + (Number(u.purchasePrice) || 0),
        0
      ),
    [availableStock]
  );

  const totalValuation =
    liveReport?.stock.totalStockValuation ?? computedValuation;
  const availableUnits =
    liveReport?.stock.totalAvailableUnits ?? availableStock.length;
  const newUnits = liveReport?.stock.newUnits ?? computedNewUnits;
  const usedUnits = liveReport?.stock.usedUnits ?? computedUsedUnits;

  // Period-aware Sales, Purchases & Expenses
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

  const salesCollected =
    selectedRange === "all" && liveReport
      ? liveReport.sales.totalCollected
      : periodSalesCollected;
  const invoicesBadge =
    selectedRange === "all" && liveReport
      ? `${liveReport.sales.totalInvoices} Invoices`
      : `${sales.length} Invoices`;

  const salesRevenue =
    selectedRange === "all" && liveReport
      ? liveReport.sales.totalRevenue
      : periodSalesRevenue;
  const purchaseCost =
    selectedRange === "all" && liveReport
      ? liveReport.purchases.totalPurchaseCost
      : periodPurchaseCost;

  const customerDue =
    selectedRange === "all" && liveReport
      ? liveReport.sales.totalCustomerDue
      : periodCustomerDue;
  const expenseBadge =
    selectedRange === "all" && liveReport
      ? `${liveReport.expenses.totalExpenseEntries} Expenses`
      : `${expenses.length} Expenses`;

  return (
    <AuthGuard>
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F5F6F8]">
        <div
          ref={rootRef}
          className="min-h-screen w-full flex flex-col px-3 pt-3 pb-24 sm:px-6 sm:py-5 lg:px-8 lg:py-6"
        >
          {/* Top Navigation Pill Bar */}
          <TopNav
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onOpenSearch={() => setSearchOpen(true)}
          />

          {/* Greeting + Controls Row aligned with Bento Grid */}
          <div className="mt-5 flex items-center gap-5">
            <div
              className="hidden lg:block w-[52px] shrink-0"
              aria-hidden="true"
            />
            <div className="flex-1">
              <DashboardHeader
                userName={userName}
                isLiveBackend={isLiveBackend}
                selectedRange={selectedRange}
                onChangeRange={(range) => {
                  setSelectedRange(range);
                  toast.info(`Period: ${DASHBOARD_PERIOD_LABELS[range]}`);
                }}
                onOpenAddModal={() => setAddModalOpen(true)}
              />
            </div>
          </div>

          {/* Main Workspace: Left Floating Dock + Full-Screen Asymmetric Bento Grid */}
          <div className="mt-5 flex-1 flex items-stretch gap-5">
            <SideRail
              activeSection={activeSideSection}
              onSelectSection={setActiveSideSection}
            />

            <main className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(280px,1fr)_minmax(0,1.65fr)_minmax(290px,1fr)] gap-5">
              {/* Column 1: Stock Valuation + Sales Collected */}
              <div className="flex flex-col gap-5">
                <StockValuationCard
                  totalValuation={totalValuation}
                  availableUnits={availableUnits}
                  newUnits={newUnits}
                  usedUnits={usedUnits}
                  isLive={isLiveBackend}
                  onInspect={() => router.push("/inventory")}
                />
                <WeeklyRestockCard
                  label="Sales Collected"
                  value={salesCollected}
                  prefix="৳"
                  decimals={2}
                  badgeText={invoicesBadge}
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

              {/* Column 3 (spans 2 rows on desktop): Sales vs Purchases + Customer Due & Suppliers */}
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
                  expenseCountBadge={expenseBadge}
                  suppliers={suppliers}
                  totalSupplierCount={suppliers.length}
                  onInspectSuppliers={() => router.push("/suppliers")}
                />
              </div>

              {/* Bottom Wide Card (spans Columns 1 & 2): Recent Inventory Units Table */}
              <div className="md:col-span-2 xl:col-span-2">
                <InventoryHistoryCard
                  items={recentHistoryItems}
                  onInspectAll={() => router.push("/inventory")}
                />
              </div>
            </main>
          </div>
        </div>

        {/* Interactive Modals */}
        <AddItemModal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          onCreated={() => void refreshDashboard()}
        />
        <QuickSearchModal
          open={searchOpen}
          items={allHistoryItems}
          onClose={() => setSearchOpen(false)}
        />
        <MobileBottomNav />
      </div>
    </AuthGuard>
  );
}
