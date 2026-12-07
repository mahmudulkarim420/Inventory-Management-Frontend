const DEFAULT_API_BASE = "http://localhost:5000/api/v1";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_BASE;

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
  };
}

let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
  if (typeof window !== "undefined") {
    if (token) {
      window.localStorage.setItem("stockora_access_token", token);
    } else {
      window.localStorage.removeItem("stockora_access_token");
    }
  }
}

export function getAccessToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (typeof window !== "undefined") {
    inMemoryAccessToken = window.localStorage.getItem("stockora_access_token");
  }
  return inMemoryAccessToken;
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
      }
    } catch {
      // Fall through to throw original 401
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
