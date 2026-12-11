"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ApiError,
  clearClientAuthArtifacts,
  getCachedSessionUser,
  getStoredUserProfile,
  hasStoredAuth,
  setCachedSessionUser,
  setStoredUserProfile,
} from "@/lib/api";
import { authService, AuthUser } from "@/services/backend";
import { useToast } from "@/components/ui/ToastProvider";

const PUBLIC_AUTH_ROUTES = ["/login", "/register", "/signup"];

function isPublicAuthRoute(pathname: string): boolean {
  return PUBLIC_AUTH_ROUTES.includes(pathname);
}

function getCurrentPathname(): string {
  if (typeof window === "undefined") return "/";
  return window.location.pathname;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sessionError: string | null;
  refreshAuth: () => Promise<AuthUser | null>;
  setAuthUser: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  sessionError: null,
  refreshAuth: async () => null,
  setAuthUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const initialVerifyPromiseRef = useRef<Promise<AuthUser | null> | null>(null);
  const notifiedTransientRef = useRef(false);

  const verifySession = useCallback(
    async (force = false): Promise<AuthUser | null> => {
      try {
        const res = await authService.getMe(force);
        const nextUser = res.data ?? null;
        if (nextUser) {
          setCachedSessionUser(nextUser);
          setStoredUserProfile(nextUser);
        }
        if (isMountedRef.current) {
          setUser(nextUser);
          setSessionError(null);
        }
        notifiedTransientRef.current = false;
        return nextUser;
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;

        // Only clear credentials on explicit 401/403 from backend
        if (status === 401 || status === 403) {
          // Wipe every client auth artifact (token, profile, session cache,
          // cookies, query cache) so a deleted/invalid session can't linger.
          clearClientAuthArtifacts();
          if (isMountedRef.current) {
            setUser(null);
            setSessionError(null);
            setLoading(false);
          }
          // api.ts' handleAuthExpired() already redirects non-auth routes to
          // /login; mirror it here for /auth/me so the redirect always happens
          // even if the 401 originated from the session-verification call.
          if (typeof window !== "undefined" && !isPublicAuthRoute(getCurrentPathname())) {
            window.location.replace("/login");
          }
          return null;
        }

        // Preserve accessToken on 429 or transient network failures
        const cachedUser =
          getCachedSessionUser<AuthUser>() ||
          (getStoredUserProfile() as AuthUser | null);

        const friendlyMsg =
          status === 429
            ? "Too many requests while verifying session. Please wait a moment."
            : "Network error while verifying session.";

        if (!notifiedTransientRef.current) {
          notifiedTransientRef.current = true;
          toast.error(
            cachedUser
              ? `${friendlyMsg} Using cached session.`
              : friendlyMsg
          );
        }

        if (isMountedRef.current) {
          if (cachedUser) {
            setUser(cachedUser);
            setSessionError(null);
          } else {
            setUser(null);
            setSessionError(friendlyMsg);
          }
        }
        return cachedUser ?? null;
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [toast]
  );

  const refreshAuth = useCallback(async () => {
    notifiedTransientRef.current = false;
    setLoading(true);
    return verifySession(true);
  }, [verifySession]);

  const setAuthUser = useCallback((nextUser: AuthUser | null) => {
    setCachedSessionUser(nextUser);
    setStoredUserProfile(nextUser);
    setUser(nextUser);
    setSessionError(null);
    setLoading(false);
    notifiedTransientRef.current = false;
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    const pathname = getCurrentPathname();
    const onAuthRoute = isPublicAuthRoute(pathname);
    const hasAuth = hasStoredAuth();

    // Hydrate cached user on client mount to eliminate serial /auth/me render
    // blocking (LCP/waterfall) while still verifying silently in the background.
    const cached =
      getCachedSessionUser<AuthUser>() ||
      (getStoredUserProfile() as AuthUser | null);
    if (cached) {
      queueMicrotask(() => {
        if (!isMountedRef.current) return;
        setUser((prev) => prev ?? cached);
        setLoading(false);
      });
    }

    // Public auth routes must NEVER block on the "Verifying secure session..."
    // preloader — render the login/register form on Frame 1.
    if (onAuthRoute) {
      if (!hasAuth && !cached) {
        // No token anywhere: there is no session to verify. Settle immediately.
        queueMicrotask(() => {
          if (!isMountedRef.current) return;
          setUser(null);
          setSessionError(null);
          setLoading(false);
        });
      } else {
        // A token exists but we still don't block: verify silently in the
        // background. If it 401s, verifySession clears everything and stays on
        // /login (handleAuthExpired does not redirect from a public auth route).
        queueMicrotask(() => {
          if (!isMountedRef.current) return;
          setLoading(false);
        });
        if (!initialVerifyPromiseRef.current) {
          initialVerifyPromiseRef.current = verifySession(false);
        }
      }
      return () => {
        isMountedRef.current = false;
      };
    }

    // Protected route with no token and no cached user: nothing to verify —
    // settle immediately so AuthGuard can redirect to /login.
    if (!hasAuth && !cached) {
      queueMicrotask(() => {
        if (!isMountedRef.current) return;
        setUser(null);
        setSessionError(null);
        setLoading(false);
      });
      return () => {
        isMountedRef.current = false;
      };
    }

    // Guard so React StrictMode double-mount or navigation never fires duplicate /auth/me requests
    if (!initialVerifyPromiseRef.current) {
      initialVerifyPromiseRef.current = verifySession(false);
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [verifySession]);

  // React to the global auth:expired event dispatched by the api.ts interceptor
  // (e.g. a 401 from any non-auth request) so local state resets immediately.
  useEffect(() => {
    const onAuthExpired = () => {
      if (!isMountedRef.current) return;
      setUser(null);
      setSessionError(null);
      setLoading(false);
    };
    window.addEventListener("auth:expired", onAuthExpired);
    return () => window.removeEventListener("auth:expired", onAuthExpired);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionError,
        refreshAuth,
        setAuthUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
