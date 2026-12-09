"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { useRouteNavigation } from "@/components/layout/WorkspaceLayout";
import {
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
  Settings,
} from "lucide-react";

const MOBILE_NAV_ROUTES = [
  { label: "Dashboard", href: "/", icon: LayoutGrid },
  { label: "Inventory", href: "/inventory", icon: Warehouse },
  { label: "Products", href: "/products", icon: Tag },
  { label: "Purchases", href: "/purchases", icon: Truck },
  { label: "Sales", href: "/sales", icon: Receipt },
  { label: "Payments", href: "/payments", icon: CreditCard },
  { label: "Suppliers", href: "/suppliers", icon: Building2 },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Expenses", href: "/expenses", icon: Wallet },
  { label: "Reports", href: "/reports", icon: FileBarChart2 },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { isOwner } = useAuth();
  const { pendingNav, startNavigation } = useRouteNavigation();
  const activeHref =
    pendingNav && pendingNav.fromPath === pathname
      ? pendingNav.href.split("?")[0].split("#")[0] || "/"
      : null;
  const activeRef = useRef<HTMLAnchorElement>(null);
  const visibleRoutes = isOwner
    ? MOBILE_NAV_ROUTES
    : MOBILE_NAV_ROUTES.filter(
        (tab) => tab.href !== "/reports" && tab.href !== "/expenses"
      );

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const el = activeRef.current;
      // Skip when hidden (md+) or non-overflowing to avoid unnecessary layout reflows
      if (!el || !el.offsetParent) return;
      const parent = el.parentElement;
      if (parent && parent.scrollWidth <= parent.clientWidth) return;
      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      el.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [pathname, activeHref]);

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-3 inset-x-3 z-40 rounded-full bg-white/95 backdrop-blur-md border border-zinc-200/80 shadow-[0_12px_34px_rgba(15,23,42,0.14)] px-2 py-1.5 print:hidden"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar scroll-smooth">
        {visibleRoutes.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeHref
            ? tab.href === "/"
              ? activeHref === "/" || activeHref.startsWith("/dashboard")
              : activeHref.startsWith(tab.href)
            : tab.href === "/"
              ? pathname === "/" || pathname.startsWith("/dashboard")
              : pathname.startsWith(tab.href);

          return (
            <Link
              key={tab.href}
              ref={isActive ? activeRef : undefined}
              href={tab.href}
              prefetch
              onClick={() =>
                startNavigation({ fromPath: pathname, href: tab.href })
              }
              aria-label={tab.label}
              title={tab.label}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                isActive
                  ? "bg-[#0D7A47] text-white shadow-xs"
                  : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              }`}
            >
              <Icon
                className="h-[18px] w-[18px]"
                strokeWidth={isActive ? 2.15 : 1.85}
              />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
