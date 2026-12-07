"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import {
  authService,
  DashboardReportSummary,
  inventoryService,
  reportService,
  supplierService,
} from "@/services/backend";
import {
  DATE_RANGE_SNAPSHOTS,
  INITIAL_INVENTORY_HISTORY,
  KEY_SUPPLIERS,
} from "@/constants/inventoryData";
import {
  DateRangePresetId,
  InventoryHistoryItem,
  NavTabId,
  SideSectionId,
  StockMovementStatus,
  SupplierProfile,
} from "@/types/inventory";
import { TopNav } from "@/components/layout/TopNav";
import { SideRail } from "@/components/layout/SideRail";
import { DashboardHeader } from "@/components/layout/DashboardHeader";
import { StockValuationCard } from "@/components/dashboard/StockValuationCard";
import { WeeklyRestockCard } from "@/components/dashboard/WeeklyRestockCard";
import { StockMovementCard } from "@/components/dashboard/StockMovementCard";
import { StockTargetCard } from "@/components/dashboard/StockTargetCard";
import { PendingRestockCard } from "@/components/dashboard/PendingRestockCard";
import { InventoryHistoryCard } from "@/components/dashboard/InventoryHistoryCard";
import { AddItemModal } from "@/components/dashboard/AddItemModal";
import { QuickSearchModal } from "@/components/dashboard/QuickSearchModal";

const AVATAR_STYLES = [
  { bgGradient: "from-amber-200 to-orange-300", accentColor: "#B45309" },
  { bgGradient: "from-emerald-200 to-teal-300", accentColor: "#047857" },
  { bgGradient: "from-sky-200 to-indigo-200", accentColor: "#1D4ED8" },
  { bgGradient: "from-stone-200 to-zinc-300", accentColor: "#3F3F46" },
];

export function InventoryDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<NavTabId>("dashboard");
  const [activeSideSection, setActiveSideSection] =
    useState<SideSectionId>("overview");
  const [selectedRange, setSelectedRange] =
    useState<DateRangePresetId>("jun-aug");
  const [historyItems, setHistoryItems] = useState<InventoryHistoryItem[]>(
    INITIAL_INVENTORY_HISTORY
  );
  const [addedValuation, setAddedValuation] = useState(0);

  // Live backend state (gracefully falls back to preview snapshot when offline)
  const [userName, setUserName] = useState<string>("Sujon");
  const [isLiveBackend, setIsLiveBackend] = useState(false);
  const [liveReport, setLiveReport] = useState<DashboardReportSummary | null>(
    null
  );
  const [liveSuppliers, setLiveSuppliers] = useState<SupplierProfile[] | null>(
    null
  );

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<HTMLDivElement>(null);

  const snapshot = DATE_RANGE_SNAPSHOTS[selectedRange];

  // Hydrate live backend data when authenticated
  useEffect(() => {
    let active = true;

    Promise.allSettled([
      authService.getMe(),
      reportService.getDashboard(),
      inventoryService.getAll(),
      supplierService.getAll(),
    ]).then(([meRes, dashRes, invRes, supRes]) => {
      if (!active) return;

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

      if (
        invRes.status === "fulfilled" &&
        Array.isArray(invRes.value.data) &&
        invRes.value.data.length > 0
      ) {
        setIsLiveBackend(true);
        const mapped: InventoryHistoryItem[] = invRes.value.data
          .slice(0, 6)
          .map((u) => {
            const statusMap: Record<string, StockMovementStatus> = {
              AVAILABLE: "In Stock",
              SOLD: "Restocked",
              DAMAGED: "Low Stock",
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
          });
        setHistoryItems(mapped);
      }

      if (
        supRes.status === "fulfilled" &&
        Array.isArray(supRes.value.data) &&
        supRes.value.data.length > 0
      ) {
        setIsLiveBackend(true);
        const mappedSup: SupplierProfile[] = supRes.value.data.map((s, idx) => {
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
        setLiveSuppliers(mappedSup);
      }
    });

    return () => {
      active = false;
    };
  }, []);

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

  // Toast GSAP animation
  useEffect(() => {
    if (!toastMessage) return;
    if (
      toastRef.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      gsap.fromTo(
        toastRef.current,
        { y: 18, opacity: 0, scale: 0.96 },
        { y: 0, opacity: 1, scale: 1, duration: 0.28, ease: "power3.out" }
      );
    }
    const timer = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  const handleAddItem = (newItem: InventoryHistoryItem) => {
    setHistoryItems((prev) => [newItem, ...prev]);
    setAddedValuation((prev) => prev + newItem.valueUsd);
    showToast(`Added ${newItem.name} (+${newItem.quantity} units)`);
  };

  const totalValuation =
    (liveReport?.stock.totalStockValuation ?? snapshot.totalStockValuation) +
    addedValuation;
  const availableUnits =
    liveReport?.stock.totalAvailableUnits ?? Number(snapshot.skuCountLabel);
  const newUnits = liveReport?.stock.newUnits ?? Math.round(availableUnits * 0.78);
  const usedUnits = liveReport?.stock.usedUnits ?? availableUnits - newUnits;

  const salesCollected =
    liveReport?.sales.totalCollected ?? snapshot.weeklyRestockUnits;
  const invoicesBadge = liveReport
    ? `${liveReport.sales.totalInvoices} Invoices`
    : snapshot.weeklyRestockDelta;

  const salesRevenue =
    liveReport?.sales.totalRevenue ?? snapshot.inboundBalance;
  const purchaseCost =
    liveReport?.purchases.totalPurchaseCost ?? snapshot.outboundBalance;

  const customerDue =
    liveReport?.sales.totalCustomerDue ?? snapshot.pendingRestockValue;
  const expenseBadge = liveReport
    ? `${liveReport.expenses.totalExpenseEntries} Expenses`
    : snapshot.pendingRestockDelta;

  const activeSuppliers = liveSuppliers ?? KEY_SUPPLIERS;

  return (
    <div className="min-h-screen w-full bg-[#F5F6F8]">
      <div
        ref={rootRef}
        className="min-h-screen w-full flex flex-col px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6"
      >
        {/* Top Navigation Pill Bar */}
        <TopNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenSearch={() => setSearchOpen(true)}
        />

        {/* Greeting + Controls Row aligned with Bento Grid */}
        <div className="mt-5 flex items-center gap-5">
          <div className="hidden lg:block w-[52px] shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <DashboardHeader
              userName={userName}
              isLiveBackend={isLiveBackend}
              selectedRange={selectedRange}
              onChangeRange={(range) => {
                setSelectedRange(range);
                showToast(`Switched period: ${DATE_RANGE_SNAPSHOTS[range].label}`);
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
                prefix="$"
                decimals={2}
                badgeText={invoicesBadge}
              />
            </div>

            {/* Column 2: Stock Movement Rectangular Bar Chart */}
            <div className="md:col-span-1 xl:col-span-1">
              <StockMovementCard
                monthlyData={snapshot.monthlyMovement}
                annualData={snapshot.annualMovement}
                onInspect={() => router.push("/analytics")}
              />
            </div>

            {/* Column 3 (spans 2 rows on desktop): Sales vs Purchases + Customer Due & Suppliers */}
            <div className="md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col gap-5">
              <StockTargetCard
                inboundBalance={salesRevenue}
                outboundBalance={purchaseCost}
                inboundSeries={snapshot.inboundSeries}
                outboundSeries={snapshot.outboundSeries}
                onInspect={() => router.push("/analytics")}
              />
              <PendingRestockCard
                customerDueValue={customerDue}
                expenseCountBadge={expenseBadge}
                suppliers={activeSuppliers}
                totalSupplierCount={activeSuppliers.length}
                onInspectSuppliers={() => router.push("/suppliers")}
              />
            </div>

            {/* Bottom Wide Card (spans Columns 1 & 2): Recent Inventory Units Table */}
            <div className="md:col-span-2 xl:col-span-2">
              <InventoryHistoryCard
                items={historyItems}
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
        onAddItem={handleAddItem}
      />
      <QuickSearchModal
        open={searchOpen}
        items={historyItems}
        onClose={() => setSearchOpen(false)}
      />

      {/* Subtle Bottom-Right Feedback Toast */}
      {toastMessage && (
        <div
          ref={toastRef}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-full bg-zinc-900 px-4 py-2.5 text-[12.5px] font-medium text-white shadow-[0_12px_30px_rgba(15,23,42,0.22)]"
        >
          <span className="h-2 w-2 rounded-full bg-[#109255]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
