"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { PremiumPreloader } from "@/components/ui/PremiumPreloader";

export { useAuth };

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, sessionError, refreshAuth } = useAuth();

  useEffect(() => {
    // Only redirect to /login when session verification has resolved unauthenticated (401/403)
    if (!loading && !user && !sessionError) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
    }
  }, [loading, user, sessionError, pathname, router]);

  if (loading) {
    return <PremiumPreloader label="Verifying secure session..." />;
  }

  if (!user && sessionError) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F5F6F8] p-4">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200/80 bg-white p-7 text-center shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-[18px] font-semibold text-zinc-900">
            Session Verification Paused
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-zinc-500">
            {sessionError}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void refreshAuth()}
              className="inline-flex items-center gap-2 rounded-full bg-[#0D7A47] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#0B683C] transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Verification
            </button>
            <Link
              href="/login"
              className="inline-flex items-center rounded-full border border-zinc-200 bg-white px-4 py-2 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <PremiumPreloader label="Redirecting to sign in..." />;
  }

  return <>{children}</>;
}
