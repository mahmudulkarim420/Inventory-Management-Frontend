import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { resolveBackendOrigin } from "@/lib/backendOrigin";

const PUBLIC_AUTH_ROUTES = new Set(["/login", "/signup", "/register"]);
const BACKEND_ORIGIN = resolveBackendOrigin();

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
  /**
   * True when a refresh token was present but the backend rejected it
   * (401/403/5xx). The caller should strip the stale auth cookies so a deleted
   * or revoked user can never loop between /login and a protected route.
   */
  stale?: boolean;
}> {
  const accessToken = request.cookies.get("accessToken")?.value;
  const refreshToken = request.cookies.get("refreshToken")?.value;

  if (!accessToken && !refreshToken) {
    return { authenticated: false };
  }

  // 1. Fast local JWT check avoids hitting backend apiLimiter on every route navigation.
  //    NOTE: a locally-valid JWT does NOT prove the user still exists in the DB
  //    (they could be deleted). We mark this as authenticated=true but with no
  //    refreshedSetCookies, so public auth routes render instead of redirect-looping.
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

      // Backend rejected the refresh token (401/403/5xx) — session is dead/stale.
      return { authenticated: false, stale: true };
    } catch {
      return { authenticated: false, stale: true };
    }
  }

  return { authenticated: false };
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const publicRoute = isPublicRoute(pathname);

  const session = await verifyOrRefreshSession(request);

  // Public auth routes (/login, /signup, /register):
  //  - Only redirect to the dashboard if we ACTIVELY refreshed the session
  //    (refreshedSetCookies present) — that proves the user still exists.
  //  - A locally-valid JWT alone does NOT prove the user exists (they may have
  //    been deleted), so let /login render cleanly instead of redirect-looping.
  //  - If the refresh was rejected, the cookies are stale — strip them so the
  //    login form renders without a lingering invalid session.
  if (publicRoute) {
    if (session.authenticated && session.refreshedSetCookies?.length) {
      const target = getSafeNextPath(request.nextUrl.searchParams.get("next"));
      const redirectRes = NextResponse.redirect(new URL(target, request.url));
      for (const cookie of session.refreshedSetCookies) {
        redirectRes.headers.append("set-cookie", cookie);
      }
      return applySecurityHeaders(redirectRes, false);
    }

    const response = NextResponse.next();
    if (session.stale) {
      response.cookies.delete("accessToken");
      response.cookies.delete("refreshToken");
    }
    return applySecurityHeaders(response, false);
  }

  // Unauthenticated users on any protected route -> redirect to /login?next=...
  // and clear any stale auth cookies so the next /login load is clean.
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
