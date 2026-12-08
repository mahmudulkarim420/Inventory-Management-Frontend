"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authService } from "@/services/backend";
import { PremiumPreloader } from "@/components/ui/PremiumPreloader";

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;
    authService
      .getMe()
      .then((res) => {
        if (!active) return;
        if (res.data) {
          setAuthorized(true);
        } else {
          router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
        }
      })
      .catch(() => {
        if (!active) return;
        router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
      });

    return () => {
      active = false;
    };
  }, [pathname, router]);

  if (!authorized) {
    return <PremiumPreloader label="Verifying secure session..." />;
  }

  return <>{children}</>;
}
