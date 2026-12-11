"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthContext";
import { TopNav } from "@/components/layout/TopNav";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { DashboardRouteSkeleton, WorkspaceRouteSkeleton } from "@/components/ui/Skeleton";
import type { NavTabId, SideSectionId } from "@/types/inventory";

export interface PendingNavigation {
  fromPath: string;
  href: string;
  tab?: NavTabId;
  section?: SideSectionId;
}

interface NavigationContextValue {
  pendingNav: PendingNavigation | null;
  startNavigation: (target: {
    fromPath?: string;
    href: string;
    tab?: NavTabId;
    section?: SideSectionId;
  }) => void;
  clearNavigation: () => void;
  syncPathname: (currentPathname: string) => void;
}

const NavigationContext = createContext<NavigationContextValue | undefined>(
  undefined,
);

const AUTH_ROUTES = ["/login", "/signup", "/register"];

function isAuthPathname(pathname: string): boolean {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function resolveRouteMeta(href: string): {
  tab?: NavTabId;
  section?: SideSectionId;
} {
  const path = (href.split("?")[0] || "/").split("#")[0] || "/";
  if (path === "/" || path.startsWith("/dashboard")) {
    return { tab: "dashboard", section: "overview" };
  }
  if (path.startsWith("/inventory")) {
    return { tab: "inventory", section: "inventory" };
  }
  if (path.startsWith("/products")) {
    return { tab: "products", section: "products" };
  }
  if (path.startsWith("/purchases")) {
    return { tab: "purchases", section: "purchases" };
  }
  if (path.startsWith("/sales")) {
    return { tab: "sales", section: "sales" };
  }
  if (path.startsWith("/payments")) {
    return { tab: "payments", section: "payments" };
  }
  if (path.startsWith("/suppliers")) {
    return { tab: "suppliers", section: "suppliers" };
  }
  if (path.startsWith("/customers")) {
    return { tab: "customers", section: "customers" };
  }
  if (path.startsWith("/expenses")) {
    return { tab: "expenses", section: "expenses" };
  }
  if (path.startsWith("/reports")) {
    return { tab: "reports", section: "reports" };
  }
  if (path.startsWith("/settings")) {
    return { tab: "settings", section: "settings" };
  }
  return {};
}

export function useRouteNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    return {
      pendingNav: null,
      startNavigation: () => {},
      clearNavigation: () => {},
      syncPathname: () => {},
    };
  }
  return ctx;
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [pendingNav, setPendingNav] = useState<PendingNavigation | null>(
    null,
  );
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const clearNavigation = useCallback(() => {
    clearTimer();
    setPendingNav(null);
  }, [clearTimer]);

  const syncPathname = useCallback(
    (currentPathname: string) => {
      setPendingNav((prev) => {
        if (!prev || prev.fromPath === currentPathname) return prev;
        clearTimer();
        return null;
      });
    },
    [clearTimer],
  );

  const startNavigation = useCallback(
    (target: {
      fromPath?: string;
      href: string;
      tab?: NavTabId;
      section?: SideSectionId;
    }) => {
      const fromPath =
        target.fromPath ??
        (typeof window !== "undefined" ? window.location.pathname : "/");
      const targetPath = (target.href.split("?")[0] || "/").split("#")[0] || "/";
      if (targetPath === fromPath) {
        clearTimer();
        setPendingNav(null);
        return;
      }
      const derived = resolveRouteMeta(target.href);
      clearTimer();
      timeoutRef.current = setTimeout(() => {
        setPendingNav(null);
        timeoutRef.current = null;
      }, 6000);
      setPendingNav({
        fromPath,
        href: target.href,
        tab: target.tab ?? derived.tab,
        section: target.section ?? derived.section,
      });
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo<NavigationContextValue>(
    () => ({
      pendingNav,
      startNavigation,
      clearNavigation,
      syncPathname,
    }),
    [clearNavigation, pendingNav, startNavigation, syncPathname],
  );

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}

function isDashboardPath(pathname: string): boolean {
  const path = (pathname.split("?")[0] || "/").split("#")[0] || "/";
  return path === "/" || path === "/dashboard" || path.startsWith("/dashboard/");
}

export function NavigationViewport({ children }: { children: ReactNode }) {
  const { pendingNav } = useRouteNavigation();
  const targetPath = pendingNav?.href
    ? (pendingNav.href.split("?")[0] || "/").split("#")[0] || "/"
    : null;
  const isTransitioning = Boolean(pendingNav && targetPath);

  return (
    <>
      {isTransitioning &&
        (isDashboardPath(targetPath!) ? (
          <DashboardRouteSkeleton />
        ) : (
          <WorkspaceRouteSkeleton />
        ))}
      <div className={isTransitioning ? "hidden" : "contents"} aria-hidden={isTransitioning}>
        {children}
      </div>
    </>
  );
}

export function PersistentTopNav() {
  const pathname = usePathname() || "/";
  const { user, loading } = useAuth();
  const { syncPathname } = useRouteNavigation();

  useEffect(() => {
    syncPathname(pathname);
  }, [pathname, syncPathname]);

  if (loading || !user || isAuthPathname(pathname)) {
    return null;
  }

  return (
    <div className="sticky top-3 z-30 w-full px-3 sm:px-6 lg:px-8 mt-3 sm:mt-5 lg:mt-6 pointer-events-none print:hidden">
      <div className="pointer-events-auto">
        <TopNav />
      </div>
    </div>
  );
}

export function PersistentMobileNav() {
  const pathname = usePathname() || "/";
  const { user, loading } = useAuth();

  if (loading || !user || isAuthPathname(pathname)) {
    return null;
  }

  return <MobileBottomNav />;
}
