"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { TopNav } from "@/components/layout/TopNav";
import { SideRail } from "@/components/layout/SideRail";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { AuthGuard } from "@/components/auth/AuthGuard";

let hasAnimatedAppNav = false;

interface AppShellProps {
  title: string;
  titleMuted?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  inlineActionsOnMobile?: boolean;
  children: React.ReactNode;
}

export function AppShell({
  title,
  titleMuted,
  subtitle,
  actions,
  inlineActionsOnMobile = false,
  children,
}: AppShellProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const isFirstNav = !hasAnimatedAppNav;
    const ctx = gsap.context(() => {
      hasAnimatedAppNav = true;
      // Use GPU transform-only motion (no opacity: 0 hide) to keep LCP/CLS clean
      gsap.fromTo(
        ".gsap-bento-card",
        { y: isFirstNav ? 10 : 5 },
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

  return (
    <AuthGuard>
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F5F6F8]">
      <div
        ref={rootRef}
        className="min-h-screen w-full flex flex-col px-3 pt-3 pb-24 sm:px-6 sm:py-5 lg:px-8 lg:py-6"
      >
        <TopNav />

        <div className="mt-5 flex items-center gap-5">
          <div className="hidden lg:block w-[52px] shrink-0" aria-hidden="true" />
          <div
            className={`gsap-page-header flex-1 flex ${
              inlineActionsOnMobile
                ? "flex-row items-center justify-between gap-2.5 sm:gap-4"
                : "flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            }`}
          >
            <div className={inlineActionsOnMobile ? "min-w-0 flex-1" : undefined}>
              <h1
                className={`${
                  inlineActionsOnMobile
                    ? "text-[20px] sm:text-[31px] leading-tight"
                    : "text-[26px] sm:text-[31px]"
                } font-medium tracking-[-0.02em] text-zinc-900`}
              >
                {title}{" "}
                {titleMuted && (
                  <span className="font-normal text-zinc-400">{titleMuted}</span>
                )}
              </h1>
              {subtitle && (
                <p
                  className={`mt-0.5 text-zinc-500 ${
                    inlineActionsOnMobile
                      ? "text-[11.5px] sm:text-[13px] leading-snug line-clamp-2"
                      : "text-[13px]"
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
            {actions && (
              <div
                className={
                  inlineActionsOnMobile
                    ? "shrink-0 flex items-center justify-end gap-1.5 sm:gap-2.5"
                    : "flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:shrink-0 sm:gap-2.5 [&>*]:justify-end"
                }
              >
                {actions}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex-1 flex items-stretch gap-5">
          <SideRail />
          <main className="flex-1 min-w-0 flex flex-col gap-5">{children}</main>
        </div>
      </div>
      <MobileBottomNav />
    </div>
    </AuthGuard>
  );
}
