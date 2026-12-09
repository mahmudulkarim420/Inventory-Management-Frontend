"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  Bell,
  Search,
  AlertTriangle,
  Package,
  LogIn,
  LogOut,
  Settings,
  UserPlus,
  Menu,
  X,
  LayoutGrid,
  Warehouse,
  Tag,
  Truck,
  Receipt,
  CreditCard,
  Building2,
  Users,
  Wallet,
  FileBarChart2,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { InventoryHistoryItem, NavTabId, StockMovementStatus } from "@/types/inventory";
import {
  authService,
  AuthUser,
  inventoryService,
  Product,
  productService,
  SaleInvoice,
  saleService,
} from "@/services/backend";
import { useAuth } from "@/components/auth/AuthContext";
import { useToast } from "@/components/ui/ToastProvider";
import { useRouteNavigation } from "@/components/layout/WorkspaceLayout";
import { QuickSearchModal } from "@/components/dashboard/QuickSearchModal";

interface TopNavProps {
  activeTab?: NavTabId;
  onSelectTab?: (tab: NavTabId) => void;
  onOpenSearch?: () => void;
}

const NAV_ITEMS: {
  id: NavTabId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: "dashboard", label: "Dashboard", href: "/", icon: LayoutGrid },
  { id: "inventory", label: "Inventory", href: "/inventory", icon: Warehouse },
  { id: "products", label: "Products", href: "/products", icon: Tag },
  { id: "purchases", label: "Purchases", href: "/purchases", icon: Truck },
  { id: "sales", label: "Sales", href: "/sales", icon: Receipt },
  { id: "payments", label: "Payments", href: "/payments", icon: CreditCard },
  { id: "suppliers", label: "Suppliers", href: "/suppliers", icon: Building2 },
  { id: "customers", label: "Customers", href: "/customers", icon: Users },
  { id: "expenses", label: "Expenses", href: "/expenses", icon: Wallet },
  { id: "reports", label: "Reports", href: "/reports", icon: FileBarChart2 },
];

function resolveActiveTab(pathname: string, fallback?: NavTabId): NavTabId {
  if (pathname.startsWith("/inventory")) return "inventory";
  if (pathname.startsWith("/products")) return "products";
  if (pathname.startsWith("/purchases")) return "purchases";
  if (pathname.startsWith("/sales")) return "sales";
  if (pathname.startsWith("/payments")) return "payments";
  if (pathname.startsWith("/orders")) return "purchases";
  if (pathname.startsWith("/suppliers")) return "suppliers";
  if (pathname.startsWith("/customers")) return "customers";
  if (pathname.startsWith("/expenses")) return "expenses";
  if (pathname.startsWith("/reports")) return "reports";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname === "/" || pathname.startsWith("/dashboard")) return "dashboard";
  return fallback ?? "dashboard";
}

function getUserInitials(user: AuthUser | null): string {
  if (!user) return "IN";
  const source = user.name || user.email || "U";
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

interface AlertsSnapshot {
  lowStockProducts: Product[];
  dueInvoices: SaleInvoice[];
  ts: number;
}

let inFlightAlertsPromise: Promise<AlertsSnapshot> | null = null;
let cachedAlertsSnapshot: AlertsSnapshot | null = null;
const ALERTS_CACHE_TTL_MS = 15000;
const DISMISSED_ALERTS_KEY = "stockora_dismissed_alerts";

function getDismissedAlerts(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_ALERTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveDismissedAlerts(keys: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    if (keys.size === 0) {
      window.sessionStorage.removeItem(DISMISSED_ALERTS_KEY);
    } else {
      window.sessionStorage.setItem(
        DISMISSED_ALERTS_KEY,
        JSON.stringify(Array.from(keys))
      );
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

async function loadShopAlerts(force = false): Promise<AlertsSnapshot> {
  if (
    !force &&
    cachedAlertsSnapshot &&
    Date.now() - cachedAlertsSnapshot.ts < ALERTS_CACHE_TTL_MS
  ) {
    return cachedAlertsSnapshot;
  }
  if (!force && inFlightAlertsPromise) {
    return inFlightAlertsPromise;
  }

  inFlightAlertsPromise = Promise.allSettled([
    productService.getAll(),
    saleService.getAll({ dueOnly: true }),
  ])
    .then(([prodRes, saleRes]) => {
      const allProducts =
        prodRes.status === "fulfilled" && Array.isArray(prodRes.value.data)
          ? prodRes.value.data
          : [];
      const lowStockProducts = allProducts
        .filter((p) => (p.stock?.totalAvailable ?? 0) <= 2)
        .sort(
          (a, b) =>
            (a.stock?.totalAvailable ?? 0) - (b.stock?.totalAvailable ?? 0)
        );

      const allDueSales =
        saleRes.status === "fulfilled" && Array.isArray(saleRes.value.data)
          ? saleRes.value.data
          : [];
      const dueInvoices = allDueSales.filter(
        (s) => (Number(s.dueAmount) || 0) > 0
      );

      const snapshot: AlertsSnapshot = {
        lowStockProducts,
        dueInvoices,
        ts: Date.now(),
      };
      cachedAlertsSnapshot = snapshot;
      return snapshot;
    })
    .finally(() => {
      inFlightAlertsPromise = null;
    });

  return inFlightAlertsPromise;
}

export function TopNav({
  activeTab,
  onSelectTab,
  onOpenSearch,
}: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { pendingNav, startNavigation } = useRouteNavigation();
  const optimisticTab =
    pendingNav && pendingNav.fromPath === pathname ? pendingNav.tab : undefined;
  const currentTab = optimisticTab ?? resolveActiveTab(pathname, activeTab);

  const [alertsOpen, setAlertsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [internalSearchOpen, setInternalSearchOpen] = useState(false);
  const [searchItems, setSearchItems] = useState<InventoryHistoryItem[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);
  const [dueInvoices, setDueInvoices] = useState<SaleInvoice[]>([]);
  const [alertsLoaded, setAlertsLoaded] = useState(false);
  const [alertsRefreshing, setAlertsRefreshing] = useState(false);
  const { user: authUser, isOwner, setAuthUser } = useAuth();
  const totalAlertCount = lowStockProducts.length + dueInvoices.length;
  const visibleNavItems = isOwner
    ? NAV_ITEMS
    : NAV_ITEMS.filter(
        (item) => item.id !== "reports" && item.id !== "expenses"
      );

  const alertsCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const accountCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const alertsPopoverRef = useRef<HTMLDivElement>(null);
  const accountPopoverRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const navContainerRef = useRef<HTMLElement>(null);
  const pillIndicatorRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const hasMeasuredPillRef = useRef(false);
  const logoIconRef = useRef<HTMLSpanElement>(null);
  const bellDotRef = useRef<HTMLSpanElement>(null);

  // GPU compositor sliding pill anchored in persistent TopNav so tab switches glide at 0ms
  useLayoutEffect(() => {
    const positionPill = (instant = false) => {
      const activeLink = tabRefs.current[currentTab];
      const indicator = pillIndicatorRef.current;
      const container = navContainerRef.current;
      if (!activeLink || !indicator) {
        if (indicator) indicator.style.opacity = "0";
        return;
      }

      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      // Batch all geometry reads before mutating compositor styles
      const targetX = activeLink.offsetLeft;
      const targetW = activeLink.offsetWidth;
      const needsScroll = Boolean(
        container && container.scrollWidth > container.clientWidth
      );

      const snap = !hasMeasuredPillRef.current || prefersReduced || instant;
      indicator.style.transitionDuration = snap ? "0ms" : "280ms";
      indicator.style.transform = `translate3d(${targetX}px, 0, 0)`;
      indicator.style.width = `${targetW}px`;
      indicator.style.opacity = "1";
      hasMeasuredPillRef.current = true;

      if (needsScroll) {
        requestAnimationFrame(() => {
          activeLink.scrollIntoView({
            behavior: prefersReduced ? "auto" : "smooth",
            block: "nearest",
            inline: "nearest",
          });
        });
      }
    };

    positionPill(false);
    const onResize = () => positionPill(true);
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
    };
  }, [currentTab, isOwner]);

  // Fetch live low stock products and pending customer due invoices
  useEffect(() => {
    if (!authUser) {
      cachedAlertsSnapshot = null;
      return;
    }
    let active = true;
    loadShopAlerts(false).then((snapshot) => {
      if (!active) return;
      const dismissed = getDismissedAlerts();
      setLowStockProducts(
        snapshot.lowStockProducts.filter((p) => !dismissed.has(`stock:${p.id}`))
      );
      setDueInvoices(
        snapshot.dueInvoices.filter((s) => !dismissed.has(`due:${s.id}`))
      );
      setAlertsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [authUser]);

  // Subtle breathing pulse on notification badge when alerts exist
  useEffect(() => {
    if (!bellDotRef.current || totalAlertCount === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.to(bellDotRef.current, {
        scale: 1.12,
        duration: 1.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    });
    return () => ctx.revert();
  }, [totalAlertCount]);

  // Staggered alert popover animation
  useEffect(() => {
    if (!alertsOpen || !alertsPopoverRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        alertsPopoverRef.current,
        { opacity: 0, y: -10, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.26, ease: "power3.out" }
      );
      gsap.fromTo(
        ".gsap-alert-row",
        { opacity: 0, x: -8 },
        {
          opacity: 1,
          x: 0,
          duration: 0.24,
          stagger: 0.05,
          delay: 0.06,
          ease: "power2.out",
        }
      );
    }, alertsPopoverRef);
    return () => ctx.revert();
  }, [alertsOpen]);

  // Account popover animation
  useEffect(() => {
    if (!accountOpen || !accountPopoverRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        accountPopoverRef.current,
        { opacity: 0, y: -10, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.24, ease: "power3.out" }
      );
    });
    return () => ctx.revert();
  }, [accountOpen]);

  // Mobile drawer animation
  useEffect(() => {
    if (!mobileMenuOpen || !mobileDrawerRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        mobileDrawerRef.current,
        { opacity: 0, y: -10, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: "power3.out" }
      );
      gsap.fromTo(
        ".gsap-mobile-nav-item",
        { opacity: 0, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.24,
          stagger: 0.03,
          delay: 0.04,
          ease: "power2.out",
        }
      );
    }, mobileDrawerRef);
    return () => ctx.revert();
  }, [mobileMenuOpen]);

  const openAlertsHover = () => {
    if (alertsCloseTimer.current) clearTimeout(alertsCloseTimer.current);
    setAccountOpen(false);
    setAlertsOpen(true);
    if (authUser) {
      loadShopAlerts(false).then((snapshot) => {
        const dismissed = getDismissedAlerts();
        setLowStockProducts(
          snapshot.lowStockProducts.filter((p) => !dismissed.has(`stock:${p.id}`))
        );
        setDueInvoices(
          snapshot.dueInvoices.filter((s) => !dismissed.has(`due:${s.id}`))
        );
        setAlertsLoaded(true);
      });
    }
  };

  const closeAlertsHover = () => {
    alertsCloseTimer.current = setTimeout(() => {
      setAlertsOpen(false);
    }, 140);
  };

  const openAccountHover = () => {
    if (accountCloseTimer.current) clearTimeout(accountCloseTimer.current);
    setAlertsOpen(false);
    setAccountOpen(true);
  };

  const closeAccountHover = () => {
    accountCloseTimer.current = setTimeout(() => {
      setAccountOpen(false);
    }, 140);
  };

  const handleRefreshAlerts = async () => {
    if (!authUser || alertsRefreshing) return;
    setAlertsRefreshing(true);
    saveDismissedAlerts(new Set());
    try {
      const snapshot = await loadShopAlerts(true);
      setLowStockProducts(snapshot.lowStockProducts);
      setDueInvoices(snapshot.dueInvoices);
      setAlertsLoaded(true);
    } finally {
      setAlertsRefreshing(false);
    }
  };

  const handleClearAlerts = () => {
    const dismissed = getDismissedAlerts();
    for (const p of lowStockProducts) dismissed.add(`stock:${p.id}`);
    for (const s of dueInvoices) dismissed.add(`due:${s.id}`);
    saveDismissedAlerts(dismissed);
    setLowStockProducts([]);
    setDueInvoices([]);
  };

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileMenuOpen(false);
    cachedAlertsSnapshot = null;
    inFlightAlertsPromise = null;
    saveDismissedAlerts(new Set());
    try {
      await authService.logout();
      setAuthUser(null);
      toast.success("Signed out successfully.");
      window.location.replace("/login");
    } catch {
      toast.error("Failed to sign out cleanly.");
      window.location.replace("/login");
    }
  };

  const handleLogoEnter = () => {
    if (!logoIconRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.to(logoIconRef.current, {
      rotate: 12,
      scale: 1.08,
      duration: 0.3,
      ease: "back.out(2)",
    });
  };

  const handleLogoLeave = () => {
    if (!logoIconRef.current) return;
    gsap.to(logoIconRef.current, {
      rotate: 0,
      scale: 1,
      duration: 0.35,
      ease: "power2.out",
    });
  };

  return (
    <>
      <header className="gsap-nav relative z-30 flex items-center justify-between gap-2 sm:gap-3 rounded-full bg-white/95 backdrop-blur-md px-3 py-2 sm:px-5 shadow-[0_2px_16px_rgba(15,23,42,0.04)] border border-zinc-200/70 print:hidden">
        {/* Left: Brand mark */}
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/"
            onClick={() => {
              startNavigation({
                fromPath: pathname,
                href: "/",
                tab: "dashboard",
                section: "overview",
              });
              onSelectTab?.("dashboard");
            }}
            onMouseEnter={handleLogoEnter}
            onMouseLeave={handleLogoLeave}
            className="flex shrink-0 items-center gap-2 focus:outline-none"
          >
            <span
              ref={logoIconRef}
              className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[#0D7A47] text-white shadow-sm"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 sm:h-5 sm:w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3a9 9 0 1 0 6.36 15.36" />
                <path d="M15 15l4.5 4.5" />
                <rect x="9" y="9" width="6" height="6" rx="1.2" />
              </svg>
            </span>
            <span className="text-[16px] sm:text-[18px] font-bold tracking-tight text-zinc-900">
              Stockora
            </span>
          </Link>
        </div>

        {/* Center Segmented Nav with GPU Sliding Pill (md+) */}
        <nav
          ref={navContainerRef}
          aria-label="Primary Navigation"
          className="relative hidden md:flex items-center overflow-x-auto thin-scrollbar rounded-full bg-[#F5F6F8] p-1 border border-zinc-200/50 max-w-full"
        >
          <span
            ref={pillIndicatorRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1 bottom-1 rounded-full bg-[#0D7A47] shadow-[0_4px_12px_rgba(13,122,71,0.28)] will-change-[transform,width] transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: 90, opacity: 0 }}
          />
          {visibleNavItems.map((item) => {
            const isActive = currentTab === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                prefetch
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                onMouseEnter={() => router.prefetch(item.href)}
                onClick={() => {
                  startNavigation({
                    fromPath: pathname,
                    href: item.href,
                    tab: item.id,
                  });
                  onSelectTab?.(item.id);
                }}
                className={`relative z-10 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors duration-200 ${
                  isActive
                    ? "font-semibold text-white"
                    : "font-medium text-zinc-600 hover:bg-white/70 hover:text-zinc-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Utility Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              if (onOpenSearch) {
                onOpenSearch();
              } else {
                setInternalSearchOpen(true);
                inventoryService
                  .getAll()
                  .then((res) => {
                    const statusMap: Record<string, StockMovementStatus> = {
                      AVAILABLE: "In Stock",
                      SOLD: "Restocked",
                      DAMAGED: "Low Stock",
                    };
                    const mapped: InventoryHistoryItem[] = (
                      Array.isArray(res.data) ? res.data : []
                    )
                      .slice(0, 30)
                      .map((u) => ({
                        id: u.id,
                        sku: u.serialNumber,
                        name: u.product?.name || "Hardware Unit",
                        category: "electronics",
                        deltaPercent: u.condition,
                        date: new Date(u.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        }),
                        time: u.condition,
                        status: statusMap[u.status] ?? "In Stock",
                        quantity: 1,
                        valueUsd: Number(u.purchasePrice) || 0,
                        warehouse: u.product?.category || "Hardware",
                      }));
                    setSearchItems(mapped);
                  })
                  .catch(() => {});
              }
            }}
            aria-label="Search SKUs and items"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F6F7F9] text-zinc-600 transition-all duration-200 hover:bg-zinc-200/70 hover:text-zinc-900 hover:scale-105 active:scale-95 cursor-pointer"
          >
            <Search className="h-[16px] w-[16px]" strokeWidth={1.9} />
          </button>

          {/* Notification Bell (Opens on Hover & Click) */}
          <div
            className="relative"
            onMouseEnter={openAlertsHover}
            onMouseLeave={closeAlertsHover}
          >
            <button
              type="button"
              onClick={() => {
                setAlertsOpen((prev) => {
                  const next = !prev;
                  if (next && authUser) {
                    loadShopAlerts(true).then((snapshot) => {
                      const dismissed = getDismissedAlerts();
                      setLowStockProducts(
                        snapshot.lowStockProducts.filter(
                          (p) => !dismissed.has(`stock:${p.id}`)
                        )
                      );
                      setDueInvoices(
                        snapshot.dueInvoices.filter(
                          (s) => !dismissed.has(`due:${s.id}`)
                        )
                      );
                      setAlertsLoaded(true);
                    });
                  }
                  return next;
                });
                setAccountOpen(false);
                setMobileMenuOpen(false);
              }}
              aria-label="Shop alerts"
              className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#F6F7F9] text-zinc-600 transition-all duration-200 hover:bg-zinc-200/70 hover:text-zinc-900 hover:scale-105 active:scale-95 cursor-pointer"
            >
              <Bell className="h-[16px] w-[16px]" strokeWidth={1.9} />
              {totalAlertCount > 0 && (
                <span
                  ref={bellDotRef}
                  className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
                >
                  {totalAlertCount > 99 ? "99+" : totalAlertCount}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div
                ref={alertsPopoverRef}
                className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2.5 w-[calc(100vw-1.5rem)] max-w-[360px] sm:w-96 flex flex-col rounded-2xl bg-white p-4 shadow-[0_14px_40px_rgba(15,23,42,0.14)] border border-zinc-200/80 z-50"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100 shrink-0">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    <span className="text-sm font-semibold text-zinc-900">
                      Shop Alerts
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {totalAlertCount > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAlerts}
                        aria-label="Clear alerts"
                        title="Dismiss current alerts"
                        className="rounded-full border border-zinc-200/80 bg-[#F8F9FA] px-2 py-0.5 text-[10.5px] font-semibold text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRefreshAlerts()}
                      disabled={alertsRefreshing}
                      aria-label="Refresh alerts"
                      title="Refresh alerts"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200/80 bg-[#F8F9FA] text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${alertsRefreshing ? "animate-spin text-[#0D7A47]" : ""}`}
                      />
                    </button>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        totalAlertCount > 0
                          ? "bg-amber-50 text-amber-700"
                          : "bg-[#E7F4ED] text-[#0D7A47]"
                      }`}
                    >
                      {totalAlertCount} active
                    </span>
                  </div>
                </div>

                {totalAlertCount === 0 ? (
                  <div className="py-6 text-center">
                    <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#E7F4ED] text-[#0D7A47]">
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    </div>
                    <p className="mt-2 text-xs font-medium text-zinc-600">
                      {alertsLoaded
                        ? "All caught up! No low stock or pending dues."
                        : "Checking shop alerts..."}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 max-h-[280px] sm:max-h-[300px] overflow-y-auto thin-scrollbar pr-1 space-y-4">
                    {/* Section 1: Low / Out of Stock */}
                    {lowStockProducts.length > 0 && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            Low / Out of Stock
                          </span>
                          <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
                            {lowStockProducts.length}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {lowStockProducts.map((product) => {
                            const available = product.stock?.totalAvailable ?? 0;
                            const isOut = available === 0;
                            const subtitle = [product.category, product.brand]
                              .filter(Boolean)
                              .join(" · ");
                            return (
                              <button
                                key={product.id}
                                type="button"
                                onClick={() => {
                                  setAlertsOpen(false);
                                  startNavigation({
                                    fromPath: pathname,
                                    href: "/purchases",
                                    tab: "purchases",
                                    section: "purchases",
                                  });
                                  router.push("/purchases");
                                }}
                                className="gsap-alert-row w-full text-left flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3 py-2 text-xs transition-colors hover:bg-[#F1F5F3] cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                      isOut
                                        ? "bg-red-50 text-red-600 border-red-200/70"
                                        : "bg-amber-50 text-amber-600 border-amber-200/70"
                                    }`}
                                  >
                                    <Package className="h-3.5 w-3.5" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-zinc-800 truncate">
                                      {product.name}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate">
                                      {subtitle || "Hardware SKU"}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 ml-2 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                    isOut
                                      ? "bg-red-50 text-red-700 border border-red-200/80"
                                      : "bg-amber-50 text-amber-700 border border-amber-200/80"
                                  }`}
                                >
                                  {isOut
                                    ? "Out of Stock · 0 left"
                                    : `${available} left`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Section 2: Pending Customer Dues */}
                    {dueInvoices.length > 0 && (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            Pending Customer Dues
                          </span>
                          <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
                            {dueInvoices.length}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {dueInvoices.map((sale) => {
                            const dueVal = Number(sale.dueAmount) || 0;
                            return (
                              <button
                                key={sale.id}
                                type="button"
                                onClick={() => {
                                  setAlertsOpen(false);
                                  const href = `/payments?customerId=${encodeURIComponent(
                                    sale.customerId
                                  )}`;
                                  startNavigation({
                                    fromPath: pathname,
                                    href,
                                    tab: "payments",
                                    section: "payments",
                                  });
                                  router.push(href);
                                }}
                                className="gsap-alert-row w-full text-left flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3 py-2 text-xs transition-colors hover:bg-[#F1F5F3] cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#0D7A47] border border-zinc-200/60">
                                    <CreditCard className="h-3.5 w-3.5" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-zinc-800 truncate">
                                      {sale.customer?.name || "Customer"}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate font-mono">
                                      {sale.invoiceNumber}
                                    </p>
                                  </div>
                                </div>
                                <span className="shrink-0 ml-2 rounded-full bg-red-50 border border-red-200/80 px-2 py-0.5 text-[10.5px] font-semibold text-red-700 tabular-nums">
                                  ৳
                                  {dueVal.toLocaleString("en-US", {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}{" "}
                                  due
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Account / Sign Out Menu (Opens on Hover & Click) */}
          <div
            className="relative"
            onMouseEnter={openAccountHover}
            onMouseLeave={closeAccountHover}
          >
            <button
              type="button"
              onClick={() => {
                setAccountOpen((prev) => !prev);
                setAlertsOpen(false);
                setMobileMenuOpen(false);
              }}
              aria-label="Account menu"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F6F7F9] hover:bg-zinc-200/70 transition-all duration-200 active:scale-95 cursor-pointer"
              title={
                authUser
                  ? `${authUser.name || authUser.email} (${authUser.role})`
                  : "Account"
              }
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#0D7A47] to-[#085A34] text-[11px] font-semibold text-white shadow-xs">
                {getUserInitials(authUser)}
              </div>
            </button>

            {accountOpen && (
              <div
                ref={accountPopoverRef}
                className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2.5 w-[calc(100vw-1.5rem)] max-w-[260px] sm:w-64 rounded-2xl bg-white p-3 shadow-[0_14px_40px_rgba(15,23,42,0.14)] border border-zinc-200/80 z-50"
              >
                {authUser ? (
                  <>
                    <div className="px-2.5 py-2 border-b border-zinc-100">
                      <p className="text-xs font-semibold text-zinc-900 truncate">
                        {authUser.name || authUser.email.split("@")[0]}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {authUser.email} · {authUser.role}
                      </p>
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <Link
                        href="/settings"
                        onClick={() => {
                          setAccountOpen(false);
                          startNavigation({
                            fromPath: pathname,
                            href: "/settings",
                            tab: "settings",
                            section: "settings",
                          });
                        }}
                        className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Settings className="h-3.5 w-3.5 text-zinc-500" />
                        <span>Settings &amp; Sessions</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1">
                    <Link
                      href="/login"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#0D7A47] hover:bg-[#E7F4ED]"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>Sign In</span>
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-zinc-500" />
                      <span>Create Account</span>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Button (< md) */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((prev) => !prev);
              setAlertsOpen(false);
              setAccountOpen(false);
            }}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            className="flex md:hidden h-9 w-9 items-center justify-center rounded-full bg-[#F6F7F9] text-zinc-700 hover:bg-zinc-200/70 transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-[17px] w-[17px]" />
            ) : (
              <Menu className="h-[17px] w-[17px]" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer (< md) */}
      {mobileMenuOpen && (
        <div
          ref={mobileDrawerRef}
          className="md:hidden relative z-30 mt-2.5 rounded-[24px] bg-white p-3.5 shadow-[0_14px_36px_rgba(15,23,42,0.12)] border border-zinc-200/80"
        >
          <div className="grid grid-cols-2 gap-1.5">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  prefetch
                  onClick={() => {
                    setMobileMenuOpen(false);
                    startNavigation({
                      fromPath: pathname,
                      href: item.href,
                      tab: item.id,
                    });
                    onSelectTab?.(item.id);
                  }}
                  className={`gsap-mobile-nav-item flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${
                    isActive
                      ? "bg-[#0D7A47] text-white font-semibold"
                      : "bg-[#F6F7F9] text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
            <Link
              href="/settings"
              onClick={() => {
                setMobileMenuOpen(false);
                startNavigation({
                  fromPath: pathname,
                  href: "/settings",
                  tab: "settings",
                  section: "settings",
                });
              }}
              className={`gsap-mobile-nav-item flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${
                currentTab === "settings"
                  ? "bg-[#0D7A47] text-white font-semibold"
                  : "bg-[#F6F7F9] text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" strokeWidth={1.9} />
              <span>Settings</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="gsap-mobile-nav-item flex items-center gap-2.5 rounded-xl bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-600 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.9} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {!onOpenSearch && (
        <QuickSearchModal
          open={internalSearchOpen}
          items={searchItems}
          onClose={() => setInternalSearchOpen(false)}
        />
      )}
    </>
  );
}
