"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  User,
  ArrowRight,
} from "lucide-react";
import { authService, AuthUser } from "@/services/backend";
import { useAuth } from "@/components/auth/AuthContext";
import { useToast } from "@/components/ui/ToastProvider";

interface AuthScreenProps {
  initialMode?: "login" | "register";
}

export function AuthScreen({ initialMode = "login" }: AuthScreenProps) {
  const router = useRouter();
  const toast = useToast();
  const { setAuthUser } = useAuth();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const formFieldsRef = useRef<HTMLFormElement>(null);

  const [emailReady, setEmailReady] = useState(false);
  const [passwordReady, setPasswordReady] = useState(false);

  // Check if user already has an active backend session
  useEffect(() => {
    let active = true;
    authService
      .getMe()
      .then((me) => {
        if (active && me.data) setCurrentUser(me.data);
      })
      .catch(() => {
        if (!active) return;
        setCurrentUser(null);
        setEmail("");
        setPassword("");
      });
    return () => {
      active = false;
    };
  }, []);

  // GSAP entrance + gentle cloud drift
  useEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.from(".gsap-auth-brand", {
        y: -12,
        opacity: 0,
        duration: 0.45,
        ease: "power3.out",
      });

      gsap.from(cardRef.current, {
        y: 26,
        opacity: 0,
        scale: 0.96,
        duration: 0.6,
        ease: "power3.out",
      });

      gsap.from(".gsap-auth-arc", {
        scale: 0.92,
        opacity: 0,
        duration: 0.9,
        stagger: 0.12,
        ease: "power2.out",
      });

      gsap.to(".gsap-cloud-drift", {
        x: 24,
        duration: 9,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  // Smooth GSAP field transition when toggling Sign In <-> Sign Up
  useEffect(() => {
    if (!formFieldsRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        formFieldsRef.current,
        { opacity: 0.4, y: 8 },
        { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }
      );
    });
    return () => ctx.revert();
  }, [mode]);

  const getRedirectTarget = () => {
    if (typeof window === "undefined") return "/";
    const raw = new URLSearchParams(window.location.search).get("next");
    if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
    return raw;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSubmitting(true);

    const target = getRedirectTarget();

    try {
      if (mode === "login") {
        const res = await authService.login({ email, password });
        setCurrentUser(res.data.user);
        setAuthUser(res.data.user);
        toast.success(
          `Signed in as ${res.data.user.name || res.data.user.email}`
        );
        router.replace(target);
      } else {
        await authService.register({ name, email, password });
        setName("");
        setEmail("");
        setPassword("");
        setEmailReady(false);
        setPasswordReady(false);
        setMode("login");
        const msg = "Account created! Please sign in with your email and password.";
        setStatusMessage(msg);
        toast.success(msg);
        router.replace("/login");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      setCurrentUser(null);
      setAuthUser(null);
      setEmail("");
      setPassword("");
      setName("");
      setErrorMessage(null);
      setStatusMessage(null);
      toast.success("Signed out successfully.");
    } catch {
      const msg = "Could not reach backend to sign out.";
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-hidden flex items-center justify-center bg-gradient-to-b from-[#9FD8F8] via-[#CAEAFD] to-[#EAF6FE] p-4 sm:p-6"
    >
      {/* Concentric subtle arcs behind card */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div className="gsap-auth-arc h-[480px] w-[480px] sm:h-[620px] sm:w-[620px] rounded-full border border-white/60" />
        <div className="gsap-auth-arc absolute h-[740px] w-[740px] sm:h-[900px] sm:w-[900px] rounded-full border border-white/40" />
      </div>

      {/* Seamless unclipped full-screen cloud puffs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="gsap-cloud-drift absolute -left-24 -bottom-24 h-80 w-[44%] rounded-full bg-white/75 blur-[72px]" />
        <div className="gsap-cloud-drift absolute left-[22%] -bottom-28 h-80 w-[50%] rounded-full bg-white/85 blur-[80px]" />
        <div className="gsap-cloud-drift absolute -right-24 -bottom-20 h-80 w-[44%] rounded-full bg-white/80 blur-[72px]" />
        <div className="gsap-cloud-drift absolute left-[8%] bottom-[12%] h-52 w-[28%] rounded-full bg-white/45 blur-[64px]" />
        <div className="gsap-cloud-drift absolute right-[10%] bottom-[16%] h-56 w-[30%] rounded-full bg-white/45 blur-[64px]" />
      </div>

      {/* Centered Auth Card */}
      <main className="relative z-20 w-full flex items-center justify-center">
        <div
          ref={cardRef}
          className="w-full max-w-[412px] rounded-[28px] bg-gradient-to-b from-[#E1F3FC]/95 via-white/95 to-white p-7 sm:p-8 shadow-[0_24px_64px_rgba(15,23,42,0.10)] border border-white/90 backdrop-blur-md"
        >
          {/* Stockora Logo at Form Top */}
          <Link
            href="/"
            className="gsap-auth-brand mx-auto flex w-fit flex-col items-center gap-2 group focus:outline-none"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D7A47] text-white shadow-[0_8px_20px_rgba(13,122,71,0.28)] border border-white/70 transition-transform duration-200 group-hover:scale-105">
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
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
            <span className="text-[15px] font-bold tracking-tight text-zinc-900">
              Stockora
            </span>
          </Link>

          {/* Heading & Subtitle */}
          <div className="mt-4 text-center">
            <h1 className="text-[22px] font-bold tracking-tight text-zinc-900">
              {mode === "login" ? "Sign in with email" : "Create your account"}
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500">
              {mode === "login"
                ? "Manage your inventory, serialized units, and sales together in one place."
                : "Set up your Stockora workspace account to sync with the backend."}
            </p>
          </div>

          {/* Active Session Banner if already signed in */}
          {currentUser && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-[#E7F4ED] px-3.5 py-2.5 text-xs text-[#0D7A47]">
              <div className="min-w-0">
                <p className="font-semibold truncate">
                  Signed in as{" "}
                  {currentUser.name || currentUser.email.split("@")[0]}
                </p>
                <p className="text-[11px] opacity-80">{currentUser.role}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0D7A47] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#096138]"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title="Sign out"
                  className="rounded-lg bg-white/80 p-1.5 text-zinc-700 hover:bg-white cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="mt-4 rounded-xl bg-[#E7F4ED] px-3.5 py-2.5 text-xs font-medium text-[#0D7A47] text-center">
              {statusMessage}
            </div>
          )}

          {errorMessage && (
            <div className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600 border border-red-200/70 text-center">
              {errorMessage}
            </div>
          )}

          {/* Form */}
          <form
            ref={formFieldsRef}
            onSubmit={handleSubmit}
            autoComplete="off"
            className="mt-5 space-y-3"
          >
            {mode === "register" && (
              <div className="flex items-center gap-2.5 rounded-xl bg-[#F1F3F6] px-3.5 py-2.5 border border-transparent focus-within:border-zinc-300 focus-within:bg-white transition-colors">
                <User className="h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full bg-transparent text-[13.5px] text-zinc-900 placeholder:text-zinc-400 outline-none"
                />
              </div>
            )}

            <div className="flex items-center gap-2.5 rounded-xl bg-[#F1F3F6] px-3.5 py-2.5 border border-transparent focus-within:border-zinc-300 focus-within:bg-white transition-colors">
              <Mail className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type="email"
                name="stockora_email"
                autoComplete="off"
                readOnly={!emailReady}
                onFocus={() => setEmailReady(true)}
                onPointerDown={() => setEmailReady(true)}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full bg-transparent text-[13.5px] text-zinc-900 placeholder:text-zinc-400 outline-none"
              />
            </div>

            <div className="flex items-center gap-2.5 rounded-xl bg-[#F1F3F6] px-3.5 py-2.5 border border-transparent focus-within:border-zinc-300 focus-within:bg-white transition-colors">
              <Lock className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type={showPassword ? "text" : "password"}
                name="stockora_password"
                autoComplete="new-password"
                readOnly={!passwordReady}
                onFocus={() => setPasswordReady(true)}
                onPointerDown={() => setPasswordReady(true)}
                required
                minLength={mode === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full bg-transparent text-[13.5px] text-zinc-900 placeholder:text-zinc-400 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                {showPassword ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="flex items-center justify-between pt-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => {
                  setMode((prev) => (prev === "login" ? "register" : "login"));
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                className="font-medium text-[#0D7A47] hover:underline cursor-pointer"
              >
                {mode === "login"
                  ? "Create an account"
                  : "Already have an account?"}
              </button>

              {mode === "login" && (
                <button
                  type="button"
                  onClick={() =>
                    setStatusMessage(
                      "Contact your workspace OWNER to reset credentials."
                    )
                  }
                  className="font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 w-full rounded-xl bg-gradient-to-b from-[#2A2D34] to-[#16181D] py-3 text-[13.5px] font-semibold text-white shadow-[0_8px_20px_rgba(15,23,42,0.22)] transition-all duration-200 hover:brightness-110 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Get Started"
                  : "Create Account"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
