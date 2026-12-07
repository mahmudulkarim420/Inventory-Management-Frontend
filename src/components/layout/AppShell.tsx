"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { TopNav } from "@/components/layout/TopNav";
import { SideRail } from "@/components/layout/SideRail";
import { AuthGuard } from "@/components/auth/AuthGuard";

interface AppShellProps {
  title: string;
  titleMuted?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  title,
  titleMuted,
  subtitle,
  actions,
  children,
}: AppShellProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from(".gsap-nav", { y: -14, opacity: 0, duration: 0.45 })
        .from(".gsap-page-header", { y: 12, opacity: 0, duration: 0.4 }, "-=0.25")
        .from(
          ".gsap-rail-pill",
          { x: -16, opacity: 0, duration: 0.4, stagger: 0.07 },
          "-=0.3"
        )
        .from(
          ".gsap-bento-card",
          {
            y: 18,
            opacity: 0,
            scale: 0.99,
            duration: 0.48,
            stagger: 0.055,
            clearProps: "transform",
          },
          "-=0.3"
        );
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <AuthGuard>
      <div className="min-h-screen w-full bg-[#F5F6F8]">
      <div
        ref={rootRef}
        className="min-h-screen w-full flex flex-col px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6"
      >
        <TopNav />

        {/* Mobile Quick Nav */}
        <div className="mt-3 flex md:hidden items-center gap-2 overflow-x-auto pb-1 thin-scrollbar">
          {[
            { label: "Dashboard", href: "/" },
            { label: "Inventory", href: "/inventory" },
            { label: "Products", href: "/products" },
            { label: "Purchases", href: "/purchases" },
            { label: "Sales", href: "/sales" },
            { label: "Payments", href: "/payments" },
            { label: "Suppliers", href: "/suppliers" },
            { label: "Customers", href: "/customers" },
            { label: "Expenses", href: "/expenses" },
            { label: "Analytics", href: "/analytics" },
            { label: "Settings", href: "/settings" },
            { label: "Sign In", href: "/login" },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="whitespace-nowrap rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200/70"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="mt-5 flex items-center gap-5">
          <div className="hidden lg:block w-[52px] shrink-0" aria-hidden="true" />
          <div className="gsap-page-header flex-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[26px] sm:text-[31px] font-medium tracking-[-0.02em] text-zinc-900">
                {title}{" "}
                {titleMuted && (
                  <span className="font-normal text-zinc-400">{titleMuted}</span>
                )}
              </h1>
              {subtitle && (
                <p className="mt-0.5 text-[13px] text-zinc-500">{subtitle}</p>
              )}
            </div>
            {actions && (
              <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
            )}
          </div>
        </div>

        <div className="mt-5 flex-1 flex items-stretch gap-5">
          <SideRail />
          <main className="flex-1 min-w-0 flex flex-col gap-5">{children}</main>
        </div>
      </div>
    </div>
    </AuthGuard>
  );
}
