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
  const token = getAccessToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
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
      } else if (refreshRes.status === 401 || refreshRes.status === 403) {
        setAccessToken(null);
        setCachedSessionUser(null);
      }
    } catch {
      // Do not clear accessToken on network errors or transient failures
    }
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

  const method = (options.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    const scope = path.split("?")[0]?.split("/").filter(Boolean)[0];
    if (scope === "auth") {
      invalidateQueryCache();
    } else if (scope) {
      invalidateQueryCache(`${scope}:`);
      invalidateQueryCache("dashboard:");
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
