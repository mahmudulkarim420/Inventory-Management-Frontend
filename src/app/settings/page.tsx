"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LogOut,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  Server,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthGuard";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { ListRowsSkeleton, Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import { authService, AuthUser } from "@/services/backend";

interface DeviceSession {
  id: string;
  userAgent?: string;
  ipAddress?: string;
  createdAt: string;
  expiresAt?: string;
}

function formatDeviceName(ua?: string): string {
  if (!ua) return "Browser Session";
  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Firefox/")
      ? "Firefox"
      : ua.includes("Chrome/")
        ? "Chrome / Brave"
        : ua.includes("Safari/")
          ? "Safari"
          : "Web Client";
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS")
      ? "macOS"
      : ua.includes("Linux")
        ? "Linux"
        : ua.includes("Android")
          ? "Android"
          : ua.includes("iPhone")
            ? "iOS"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { setAuthUser } = useAuth();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);

  const loadSettings = () => {
    setLoading(true);
    Promise.all([authService.getMe(), authService.getSessions()])
      .then(([me, sess]) => {
        setError(null);
        setUser(me.data);
        setSessions(Array.isArray(sess.data) ? sess.data : []);
      })
      .catch((err) => {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Sign in to manage sessions.",
          auth: isAuth,
        });
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    let active = true;
    Promise.all([authService.getMe(), authService.getSessions()])
      .then(([me, sess]) => {
        if (!active) return;
        setError(null);
        setUser(me.data);
        setSessions(Array.isArray(sess.data) ? sess.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Sign in to manage sessions.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRevoke = async (sessionId: string) => {
    const isCurrent = user?.sessionId === sessionId;
    try {
      await authService.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));

      if (isCurrent) {
        await authService.logout();
        setAuthUser(null);
        toast.info("Current device session revoked. Please sign in again.");
        router.replace("/login");
        return;
      }

      toast.success("Device session revoked.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke session.");
    }
  };

  const handleLogoutAll = async () => {
    try {
      await authService.logoutAll();
      setAuthUser(null);
      setUser(null);
      setSessions([]);
      toast.success("Signed out from all devices.");
      router.replace("/login");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to sign out all devices.");
    }
  };

  return (
    <AppShell
      title="Settings"
      titleMuted="& Sessions"
      subtitle="Shop profile, role access, and active device sessions (max 3 devices)"
      inlineActionsOnMobile
      actions={
        user ? (
          <button
            type="button"
            onClick={() => void handleLogoutAll()}
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-white px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-medium text-red-600 border border-red-200 hover:bg-red-50 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>
              Revoke All<span className="hidden sm:inline"> Devices</span>
            </span>
          </button>
        ) : (
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0D7A47] px-3.5 py-1.5 sm:px-4 sm:py-2 text-[12px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] whitespace-nowrap"
          >
            <span>Sign In</span>
          </Link>
        )
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={loadSettings}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="gsap-bento-card bento-card p-4 sm:p-6 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-100">
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
              <Server className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[14px] sm:text-[15.5px] font-semibold text-zinc-900 leading-tight">
                Account Profile
              </h2>
              <p className="text-[11px] sm:text-xs text-zinc-400">
                Role permissions &amp; device quota
              </p>
            </div>
          </div>

          {loading && !user ? (
            <div className="rounded-2xl bg-[#0D7A47]/15 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-20 bg-[#0D7A47]/20" />
                <Skeleton className="h-4 w-16 rounded-full bg-[#0D7A47]/20" />
              </div>
              <Skeleton className="h-6 w-36 bg-[#0D7A47]/25" />
              <Skeleton className="h-3.5 w-44 bg-[#0D7A47]/20" />
            </div>
          ) : user ? (
            <div className="rounded-2xl bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 text-white">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-100">
                  <ShieldCheck className="h-4 w-4" />
                  <span>{user.role}</span>
                </span>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium">
                  {sessions.length}/3 Devices
                </span>
              </div>
              <p className="mt-2 text-lg font-bold">
                {user.name || user.email?.split("@")[0] || "User"}
              </p>
              <p className="text-xs text-emerald-100/85">{user.email}</p>
            </div>
          ) : null}
        </div>

        <div className="gsap-bento-card bento-card p-4 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
            <h2 className="text-[14px] sm:text-[15.5px] font-semibold text-zinc-900">
              Active Device Sessions ({sessions.length})
            </h2>
            <span className="text-[11px] font-medium text-zinc-400">
              30-day session lifetime
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {loading ? (
              <ListRowsSkeleton count={3} />
            ) : sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                No active sessions to display.
              </p>
            ) : (
              sessions.map((s) => {
                const isCurrent = user?.sessionId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 sm:px-4 text-xs border transition-colors ${
                      isCurrent
                        ? "bg-[#EFF8F3] border-[#0D7A47]/20"
                        : "bg-[#F8F9FA] border-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <MonitorSmartphone className="h-4 w-4 shrink-0 text-[#0D7A47]" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <p
                            className="truncate font-semibold text-zinc-800"
                            title={s.userAgent || "Browser Session"}
                          >
                            {formatDeviceName(s.userAgent)}
                          </p>
                          {isCurrent && (
                            <span className="shrink-0 rounded-full bg-[#0D7A47] px-2 py-0.5 text-[10px] font-semibold text-white">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug break-words">
                          {s.ipAddress || "local"} · Signed in{" "}
                          {new Date(s.createdAt).toLocaleString()}
                          {s.expiresAt
                            ? ` · Expires ${new Date(s.expiresAt).toLocaleDateString()}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevoke(s.id)}
                      aria-label="Revoke session"
                      title={
                        isCurrent
                          ? "Revoke current device & sign out"
                          : "Revoke device session"
                      }
                      className="shrink-0 rounded-full p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
