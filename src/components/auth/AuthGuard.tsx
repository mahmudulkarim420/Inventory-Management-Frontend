"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authService } from "@/services/backend";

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
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F5F6F8]">
        <div className="flex flex-col items-center gap-3">
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#0D7A47]/20 border-t-[#0D7A47]" />
          <p className="text-xs font-medium text-zinc-500">
            Verifying session...
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
