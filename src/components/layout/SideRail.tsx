"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useAuth } from "@/components/auth/AuthContext";
import { useRouteNavigation } from "@/components/layout/WorkspaceLayout";
import {
  LayoutGrid,
  Warehouse,
  Tag,
  FileBarChart2,
  Truck,
  Receipt,
  CreditCard,
  Building2,
  Users,
  Wallet,
  Settings,
  LogIn,
} from "lucide-react";
import { SideSectionId } from "@/types/inventory";

interface SideRailProps {
  activeSection?: SideSectionId;
  onSelectSection?: (section: SideSectionId) => void;
}

interface RailItem {
  id: SideSectionId;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const GROUP_ONE: RailItem[] = [
  { id: "overview", label: "Dashboard", href: "/", icon: LayoutGrid },
  { id: "inventory", label: "Inventory Units", href: "/inventory", icon: Warehouse },
  { id: "products", label: "Products Catalog", href: "/products", icon: Tag },
  { id: "reports", label: "Financial Reports", href: "/reports", icon: FileBarChart2 },
];

const GROUP_TWO: RailItem[] = [
  { id: "purchases", label: "Purchases (Inbound)", href: "/purchases", icon: Truck },
  { id: "sales", label: "Sales Invoices", href: "/sales", icon: Receipt },
  { id: "payments", label: "Payments", href: "/payments", icon: CreditCard },
  { id: "suppliers", label: "Suppliers", href: "/suppliers", icon: Building2 },
  { id: "customers", label: "Customers", href: "/customers", icon: Users },
  { id: "expenses", label: "Expenses Ledger", href: "/expenses", icon: Wallet },
];

const GROUP_THREE: RailItem[] = [
  { id: "settings", label: "Settings & Sessions", href: "/settings", icon: Settings },
  { id: "login", label: "Sign In / Account", href: "/login", icon: LogIn },
];

function resolveActiveFromPath(pathname: string, fallback?: SideSectionId): SideSectionId {
  if (pathname.startsWith("/inventory")) return "inventory";
  if (pathname.startsWith("/products")) return "products";
  if (pathname.startsWith("/reports")) return "reports";
  if (pathname.startsWith("/purchases") || pathname.startsWith("/orders")) return "purchases";
  if (pathname.startsWith("/sales")) return "sales";
  if (pathname.startsWith("/payments")) return "payments";
  if (pathname.startsWith("/suppliers")) return "suppliers";
  if (pathname.startsWith("/customers")) return "customers";
  if (pathname.startsWith("/expenses")) return "expenses";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname.startsWith("/login")) return "login";
  if (pathname === "/" || pathname.startsWith("/dashboard")) return fallback ?? "overview";
  return fallback ?? "overview";
}

export function SideRail({ activeSection, onSelectSection }: SideRailProps) {
  const pathname = usePathname();
  const { isOwner } = useAuth();
  const { pendingNav, startNavigation } = useRouteNavigation();
  const optimisticSection =
    pendingNav && pendingNav.fromPath === pathname ? pendingNav.section : undefined;
  const currentSection =
    optimisticSection ?? resolveActiveFromPath(pathname, activeSection);
  const railRef = useRef<HTMLElement>(null);
  const visibleGroupOne = isOwner
    ? GROUP_ONE
    : GROUP_ONE.filter((item) => item.id !== "reports");
  const visibleGroupTwo = isOwner
    ? GROUP_TWO
    : GROUP_TWO.filter((item) => item.id !== "expenses");

  useEffect(() => {
    if (!railRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const activeBtn = railRef.current.querySelector(
      `[data-rail-id="${currentSection}"]`
    );
    if (!activeBtn) return;

    gsap.fromTo(
      activeBtn,
      { scale: 0.88 },
      { scale: 1.04, duration: 0.34, ease: "back.out(2.2)" }
    );
  }, [currentSection]);

  const handleIconHover = (e: React.MouseEvent<HTMLAnchorElement>, enter: boolean) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.to(e.currentTarget, {
      scale: enter ? 1.08 : 1,
      duration: 0.22,
      ease: "power2.out",
    });
  };

  const renderPillLink = (item: RailItem) => {
    const Icon = item.icon;
    const isActive = currentSection === item.id;

    return (
      <Link
        key={item.id}
        href={item.href}
        prefetch
        data-rail-id={item.id}
        onClick={() => {
          startNavigation({
            fromPath: pathname,
            href: item.href,
            section: item.id,
          });
          onSelectSection?.(item.id);
        }}
        onMouseEnter={(e) => handleIconHover(e, true)}
        onMouseLeave={(e) => handleIconHover(e, false)}
        title={item.label}
        aria-label={item.label}
        className={`group relative flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-200 ${
          isActive
            ? "bg-[#0D7A47] text-white shadow-[0_4px_12px_rgba(13,122,71,0.3)]"
            : "text-zinc-500 hover:bg-[#F3F5F6] hover:text-zinc-900"
        }`}
      >
        <Icon
          className="h-[16px] w-[16px]"
          strokeWidth={isActive ? 2.1 : 1.8}
        />
        <span className="pointer-events-none absolute left-12 z-40 translate-x-1 whitespace-nowrap rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <aside
      ref={railRef}
      aria-label="Quick Navigation Dock"
      className="hidden lg:flex flex-col justify-between gap-3 py-1 select-none print:hidden"
    >
      <div className="flex flex-col gap-3">
        {/* Group 1: Core & Analytics */}
        <div className="gsap-rail-pill pill-dock flex flex-col items-center gap-1.5 p-1.5">
          {visibleGroupOne.map(renderPillLink)}
        </div>

        {/* Group 2: Orders, Contacts & Expenses */}
        <div className="gsap-rail-pill pill-dock flex flex-col items-center gap-1.5 p-1.5">
          {visibleGroupTwo.map(renderPillLink)}
        </div>
      </div>

      {/* Group 3: System & Auth */}
      <div className="gsap-rail-pill pill-dock flex flex-col items-center gap-1.5 p-1.5">
        {GROUP_THREE.map(renderPillLink)}
      </div>
    </aside>
  );
}
