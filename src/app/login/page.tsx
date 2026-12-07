"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LogIn,
  UserPlus,
  LogOut,
  ShieldCheck,
  MonitorSmartphone,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { authService, AuthUser, UserRole } from "@/services/backend";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("OWNER");

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessions, setSessions] = useState<
    Array<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string }>
  >([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadSession = async () => {
    try {
      const me = await authService.getMe();
      setCurrentUser(me.data);
      const sess = await authService.getSessions();
      setSessions(sess.data || []);
    } catch {
      setCurrentUser(null);
      setSessions([]);
    }
  };

  useEffect(() => {
    let active = true;
    authService
      .getMe()
      .then(async (me) => {
        if (!active) return;
        setCurrentUser(me.data);
        const sess = await authService.getSessions();
        if (active) setSessions(sess.data || []);
      })
      .catch(() => {
        if (!active) return;
        setCurrentUser(null);
        setSessions([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSubmitting(true);

    try {
      if (mode === "login") {
        const res = await authService.login({ email, password });
        setCurrentUser(res.data.user);
        setStatusMessage(`Signed in as ${res.data.user.name} (${res.data.user.role})`);
        await loadSession();
        setTimeout(() => router.push("/"), 600);
      } else {
        await authService.register({ name, email, password, role });
        setStatusMessage("Account registered! You can now sign in.");
        setMode("login");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication failed"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      setCurrentUser(null);
      setSessions([]);
      setStatusMessage("Signed out cleanly.");
    } catch {
      setErrorMessage("Could not reach backend to sign out.");
    }
  };

  return (
    <AppShell
      title="Account"
      titleMuted="& Sessions"
      subtitle="Connect to Inventory Management Backend (/api/v1/auth)"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Auth Form Card */}
        <div className="gsap-bento-card bento-card p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-100">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                {mode === "login" ? (
                  <LogIn className="h-5 w-5" />
                ) : (
                  <UserPlus className="h-5 w-5" />
                )}
              </span>
              <div>
                <h2 className="text-[16px] font-semibold text-zinc-900">
                  {mode === "login" ? "Sign In to Backend" : "Register Account"}
                </h2>
                <p className="text-[12px] text-zinc-400">
                  JWT + HTTP-only cookie authentication
                </p>
              </div>
            </div>

            <div className="flex rounded-full bg-[#F5F6F8] p-1 border border-zinc-200/60">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  mode === "login"
                    ? "bg-[#0D7A47] text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  mode === "register"
                    ? "bg-[#0D7A47] text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Register
              </button>
            </div>
          </div>

          {statusMessage && (
            <div className="mt-4 rounded-xl bg-[#E7F4ED] px-4 py-2.5 text-[13px] font-medium text-[#0D7A47]">
              {statusMessage}
            </div>
          )}
          {errorMessage && (
            <div className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-[13px] font-medium text-red-700 border border-red-200/70">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "register" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Sujon Ahmed"
                    className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
                  >
                    <option value="OWNER">OWNER</option>
                    <option value="STAFF">STAFF</option>
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@stockora.io"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#0D7A47] py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(13,122,71,0.26)] hover:bg-[#096138] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? "Connecting..."
                : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
            </button>
          </form>
        </div>

        {/* Active Profile & Sessions Card */}
        <div className="gsap-bento-card bento-card p-6 lg:col-span-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-zinc-100">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F6F8] text-zinc-700">
                  <ShieldCheck className="h-5 w-5 text-[#0D7A47]" />
                </span>
                <div>
                  <h2 className="text-[16px] font-semibold text-zinc-900">
                    Active Session
                  </h2>
                  <p className="text-[12px] text-zinc-400">
                    Current authenticated profile & devices
                  </p>
                </div>
              </div>
              {currentUser && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>

            {currentUser ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
                      Authenticated User
                    </span>
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                      {currentUser.role}
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-bold">
                    {currentUser.name || currentUser.email?.split("@")[0] || "User"}
                  </p>
                  <p className="text-xs text-emerald-100/85">
                    {currentUser.email}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                    Active Devices ({sessions.length})
                  </p>
                  <div className="space-y-2 max-h-44 overflow-y-auto thin-scrollbar">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-xl bg-[#F7F8FA] px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MonitorSmartphone className="h-4 w-4 shrink-0 text-[#0D7A47]" />
                          <span className="truncate font-medium text-zinc-800">
                            {s.userAgent || "Browser Session"}
                          </span>
                        </div>
                        <span className="text-zinc-400 shrink-0 ml-2">
                          {s.ipAddress || "local"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-zinc-200 p-6 text-center">
                <p className="text-sm font-medium text-zinc-700">
                  No active backend session
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Sign in with your backend credentials (`http://localhost:5000/api/v1`) to load live products, orders, and reports.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
