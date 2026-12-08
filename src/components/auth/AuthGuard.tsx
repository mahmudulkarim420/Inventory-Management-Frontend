"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthContext";
import { PremiumPreloader } from "@/components/ui/PremiumPreloader";

export { useAuth };

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
    }
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return <PremiumPreloader label="Verifying secure session..." />;
  }

  return <>{children}</>;
}
