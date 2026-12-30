const DEFAULT_API_BASE = "/api/v1";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_BASE;

export interface PaginationMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

interface CacheEntry<T> {
  value: T;
  ts: number;
}

const queryMemoryCache = new Map<string, CacheEntry<unknown>>();
const DEFAULT_CACHE_TTL_MS = 120_000;

export function getQueryCache<T>(
  key: string,
  maxAgeMs = DEFAULT_CACHE_TTL_MS
): T | undefined {
  const entry = queryMemoryCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.ts > maxAgeMs) {
    queryMemoryCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setQueryCache<T>(key: string, value: T): void {
  queryMemoryCache.set(key, { value, ts: Date.now() });
}

export function invalidateQueryCache(prefix?: string): void {
  if (!prefix) {
    queryMemoryCache.clear();
    return;
  }
  for (const key of queryMemoryCache.keys()) {
    if (key.startsWith(prefix)) {
      queryMemoryCache.delete(key);
    }
  }
}

export function buildQueryCacheKey(
  scope: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!params) return `${scope}:all`;
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`);
  return entries.length > 0 ? `${scope}:${entries.join("&")}` : `${scope}:all`;
}

export function getActionErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      return err.message || "Duplicate record already exists.";
    }
    if (err.status === 400) {
      return (
        err.message ||
        "Invalid request or record is linked to existing history."
      );
    }
    return err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

const ACCESS_TOKEN_KEY = "stockora_access_token";
const USER_PROFILE_KEY = "stockora_user_profile";
const SESSION_USER_KEY = "stockora_session_user";

// Cookies set by the backend (httpOnly) — we can't read their values, but we can
// request their deletion by name so a stale session never survives a 401.
const AUTH_COOKIE_NAMES = ["accessToken", "refreshToken"];

/**
 * Routes that are allowed to return 401/403 without triggering a global logout.
 * POST /auth/login and POST /auth/register legitimately return 401 (bad creds)
 * or 403 (validation/role), which must NOT wipe an existing session.
 */
function isAuthSubmitRequest(method: string, path: string): boolean {
  if (method !== "POST") return false;
  return path === "/auth/login" || path === "/auth/register";
}

function isOnPublicAuthRoute(): boolean {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname;
  return p === "/login" || p === "/register" || p === "/signup";
}

function hasAuthCookie(): boolean {
  if (typeof document === "undefined") return false;
  return AUTH_COOKIE_NAMES.some((name) =>
    document.cookie.split(";").some((c) => c.trim().startsWith(`${name}=`))
  );
}

export function hasStoredAuth(): boolean {
  return Boolean(getAccessToken()) || hasAuthCookie();
}

function clearAuthCookies(): void {
  if (typeof document === "undefined") return;
  for (const name of AUTH_COOKIE_NAMES) {
    document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    // Also attempt the secure variant in case the cookie was set with Secure.
    document.cookie = `${name}=; Max-Age=0; path=/; Secure; SameSite=None`;
  }
}

/**
 * Remove every client-side auth artifact: localStorage token + profile,
 * sessionStorage session cache, in-memory caches, httpOnly auth cookies,
 * and the in-memory query cache.
 */
export function clearClientAuthArtifacts(): void {
  inMemoryAccessToken = null;
  inMemorySessionUser = null;
  setAccessToken(null);
  setCachedSessionUser(null);
  setStoredUserProfile(null);
  clearAuthCookies();
  invalidateQueryCache();
}

/**
 * Triggered whenever a backend request reports an invalid/expired session
 * (401 or 403 on a non-auth-submit request). Clears all auth state, fires a
 * global `auth:expired` event for any in-memory listeners, and hard-redirects
 * to /login unless the user is already on a public auth route.
 */
export function handleAuthExpired(): void {
  clearClientAuthArtifacts();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("auth:expired"));
    if (!isOnPublicAuthRoute()) {
      // Hard navigation so a fresh /login renders without any stale
      // Router Cache / in-memory auth state from the deleted session.
      window.location.replace("/login");
    }
  }
}

let inMemoryAccessToken: string | null = null;
let inMemorySessionUser: unknown = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
  if (typeof window !== "undefined") {
    if (token) {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  }
}

export function getAccessToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (typeof window !== "undefined") {
    inMemoryAccessToken = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  }
  return inMemoryAccessToken;
}

export function setStoredUserProfile(
  profile: { id: string; name?: string; email: string; role: string } | null
) {
  if (typeof window === "undefined") return;
  if (profile) {
    window.localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
  } else {
    window.localStorage.removeItem(USER_PROFILE_KEY);
  }
}

export function getStoredUserProfile(): {
  id: string;
  name?: string;
  email: string;
  role: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedSessionUser<T>(user: T | null) {
  inMemorySessionUser = user;
  if (typeof window === "undefined") return;
  try {
    if (user) {
      window.sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    } else {
      window.sessionStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // Ignore sessionStorage quota/security errors
  }
}

export function getCachedSessionUser<T>(): T | null {
  if (inMemorySessionUser) return inMemorySessionUser as T;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    inMemorySessionUser = JSON.parse(raw);
    return inMemorySessionUser as T;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function performRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<ApiResponse<T>> {
  const method = (options.method || "GET").toUpperCase();
  const isAuthSubmit = isAuthSubmitRequest(method, path);

  const token = getAccessToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    ...options,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && retryOn401 && !path.startsWith("/auth/")) {
    try {
      const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
        method: "POST",
        credentials: "include",
      });
      if (refreshRes.ok) {
        const refreshJson = (await refreshRes.json()) as ApiResponse<{
          accessToken?: string;
        }>;
        if (refreshJson.data?.accessToken) {
          setAccessToken(refreshJson.data.accessToken);
        }
        return performRequest<T>(path, options, false);
      }
      // Refresh failed (401/403/5xx): the session is dead — fall through to
      // the global auth-expired handler below using the original 401 response.
    } catch {
      // Network error during refresh: do not wipe the session on transient
      // failures; fall through and surface the original response instead.
    }
  }

  // Any non-auth-submit request that ends as 401 or 403 means the session is
  // invalid (token expired, user deleted, or session revoked). Wipe every
  // client auth artifact and send the user to /login immediately.
  if ((res.status === 401 || res.status === 403) && !isAuthSubmit) {
    handleAuthExpired();
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    json = null;
  }

  if (!res.ok) {
    throw new ApiError(
      json?.message || `Request failed with status ${res.status}`,
      res.status
    );
  }

  if (method !== "GET" && method !== "HEAD") {
    const scope = path.split("?")[0]?.split("/").filter(Boolean)[0];
    if (scope === "auth") {
      invalidateQueryCache();
    } else if (scope) {
      invalidateQueryCache(`${scope}:`);
      invalidateQueryCache("dashboard:");
      if (scope === "supplier-payments" || scope === "purchases") {
        invalidateQueryCache("purchases:");
        invalidateQueryCache("suppliers:");
        invalidateQueryCache("supplier-payments:");
        invalidateQueryCache("reports:");
        if (scope === "purchases") {
          invalidateQueryCache("inventory:");
          invalidateQueryCache("products:");
        }
      } else if (scope === "payments" || scope === "sales") {
        invalidateQueryCache("sales:");
        invalidateQueryCache("customers:");
        invalidateQueryCache("payments:");
        invalidateQueryCache("reports:");
        if (scope === "sales") {
          invalidateQueryCache("inventory:");
          invalidateQueryCache("products:");
        }
      }
    }
  }

  return (
    json ?? {
      success: true,
      message: "OK",
      data: undefined as T,
    }
  );
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  return performRequest<T>(path, options, true);
}
