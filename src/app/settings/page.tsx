"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  LogOut,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  CheckCircle2,
  Server,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { API_BASE_URL, ApiError } from "@/lib/api";
import { authService, AuthUser } from "@/services/backend";

export default function SettingsPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessions, setSessions] = useState<
    Array<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string }>
  >([]);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadSettings = () => {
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
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRevoke = async (sessionId: string) => {
    try {
      await authService.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setToast("Device session revoked.");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to revoke session");
    }
  };

  const handleLogoutAll = async () => {
    try {
      await authService.logoutAll();
      setUser(null);
      setSessions([]);
      setToast("Signed out from all devices.");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to sign out all");
    }
  };

  return (
    <AppShell
      title="Settings"
      titleMuted="& Sessions"
      subtitle="Backend connection, profile & active device sessions"
      actions={
        user ? (
          <button
            type="button"
            onClick={() => void handleLogoutAll()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-medium text-red-600 border border-red-200 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Revoke All Devices</span>
          </button>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138]"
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

      {toast && (
        <div className="flex items-center justify-between rounded-2xl bg-[#E7F4ED] px-4 py-2.5 text-[13px] font-medium text-[#0D7A47]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="gsap-bento-card bento-card p-6 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
              <Server className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-zinc-900">
                Backend Environment
              </h2>
              <p className="text-xs text-zinc-400">API endpoint & profile</p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F8FA] p-3.5 text-xs">
            <p className="text-zinc-400">API Base URL</p>
            <p className="mt-1 font-mono font-semibold text-zinc-900">
              {API_BASE_URL}
            </p>
          </div>

          {user && (
            <div className="rounded-2xl bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 text-white">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-100">
                  <ShieldCheck className="h-4 w-4" />
                  <span>{user.role}</span>
                </span>
              </div>
              <p className="mt-2 text-lg font-bold">
                {user.name || user.email?.split("@")[0] || "User"}
              </p>
              <p className="text-xs text-emerald-100/85">{user.email}</p>
            </div>
          )}
        </div>

        <div className="gsap-bento-card bento-card p-6 lg:col-span-7">
          <h2 className="text-[15.5px] font-semibold text-zinc-900 pb-3 border-b border-zinc-100">
            Active Device Sessions ({sessions.length})
          </h2>

          <div className="mt-4 space-y-2.5">
            {sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                No active sessions to display.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MonitorSmartphone className="h-4 w-4 shrink-0 text-[#0D7A47]" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-800">
                        {s.userAgent || "Browser Session"}
                      </p>
                      <p className="text-zinc-400">
                        {s.ipAddress || "local"} ·{" "}
                        {new Date(s.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevoke(s.id)}
                    aria-label="Revoke session"
                    className="rounded-full p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
