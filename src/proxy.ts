import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_AUTH_ROUTES = new Set(["/login", "/signup", "/register"]);
const DEFAULT_BACKEND_URL =
  "https://inventory-management-backend-cw66.onrender.com";
const BACKEND_ORIGIN = (
  process.env.BACKEND_URL || DEFAULT_BACKEND_URL
).replace(/\/+$/, "");

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_AUTH_ROUTES.has(pathname);
}

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  return rawNext;
}

function applySecurityHeaders(
  res: NextResponse,
  isProtected: boolean
): NextResponse {
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (isProtected) {
    res.headers.set("Cache-Control", "private, no-cache, must-revalidate");
  }
  return res;
}

function isJwtUnexpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(atob(base64)) as { exp?: number; id?: string };
    if (!json.id) return false;
    if (typeof json.exp === "number" && json.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function verifyOrRefreshSession(request: NextRequest): Promise<{
  authenticated: boolean;
  refreshedSetCookies?: string[];
}> {
  const accessToken = request.cookies.get("accessToken")?.value;
  const refreshToken = request.cookies.get("refreshToken")?.value;

  if (!accessToken && !refreshToken) {
    return { authenticated: false };
  }

  // 1. Fast local JWT check avoids hitting backend apiLimiter on every route navigation
  if (accessToken && isJwtUnexpired(accessToken)) {
    return { authenticated: true };
  }

  const cookieHeader = request.headers.get("cookie") || "";

  // 2. Attempt silent refresh using refreshToken cookie when accessToken is missing/expired
  if (refreshToken) {
    try {
      const refreshRes = await fetch(
        `${BACKEND_ORIGIN}/api/v1/auth/refresh-token`,
        {
          method: "POST",
          headers: {
            cookie: cookieHeader,
            "content-type": "application/json",
          },
          body: JSON.stringify({ refreshToken }),
          cache: "no-store",
        }
      );

      if (refreshRes.ok) {
        const setCookies =
          typeof refreshRes.headers.getSetCookie === "function"
            ? refreshRes.headers.getSetCookie()
            : [];
        const fallbackCookie = refreshRes.headers.get("set-cookie");
        const refreshedSetCookies =
          setCookies.length > 0
            ? setCookies
            : fallbackCookie
              ? [fallbackCookie]
              : [];
        return { authenticated: true, refreshedSetCookies };
      }
    } catch {
      return { authenticated: false };
    }
  }

  return { authenticated: false };
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const publicRoute = isPublicRoute(pathname);

  const session = await verifyOrRefreshSession(request);

  // Logged-in users visiting /login, /signup, or /register go to dashboard (or ?next=)
  if (publicRoute) {
    if (session.authenticated) {
      const target = getSafeNextPath(request.nextUrl.searchParams.get("next"));
      const redirectRes = NextResponse.redirect(new URL(target, request.url));
      for (const cookie of session.refreshedSetCookies ?? []) {
        redirectRes.headers.append("set-cookie", cookie);
      }
      return applySecurityHeaders(redirectRes, false);
    }
    return applySecurityHeaders(NextResponse.next(), false);
  }

  // Unauthenticated users on any protected route -> redirect to /login?next=...
  if (!session.authenticated) {
    const loginUrl = new URL("/login", request.url);
    const fullTarget = `${pathname}${search}`;
    if (fullTarget && fullTarget !== "/") {
      loginUrl.searchParams.set("next", fullTarget);
    }

    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.cookies.delete("accessToken");
    redirectRes.cookies.delete("refreshToken");
    return applySecurityHeaders(redirectRes, true);
  }

  // Authenticated request allowed through
  const response = NextResponse.next();
  for (const cookie of session.refreshedSetCookies ?? []) {
    response.headers.append("set-cookie", cookie);
  }
  return applySecurityHeaders(response, true);
}

export const config = {
  matcher: [
    "/((?!api/v1|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
