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
  getCachedSessionUser,
  getStoredUserProfile,
  setAccessToken,
  setCachedSessionUser,
  setStoredUserProfile,
} from "@/lib/api";
import { authService, AuthUser } from "@/services/backend";
import { useToast } from "@/components/ui/ToastProvider";

interface AuthContextValue {
  user: AuthUser | null;
  isOwner: boolean;
  loading: boolean;
  sessionError: string | null;
  refreshAuth: () => Promise<AuthUser | null>;
  setAuthUser: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isOwner: false,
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
          setAccessToken(null);
          setCachedSessionUser(null);
          setStoredUserProfile(null);
          if (isMountedRef.current) {
            setUser(null);
            setSessionError(null);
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

    // Hydrate cached user on client mount to eliminate serial /auth/me render blocking (LCP/waterfall)
    // while still verifying session silently in the background.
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

    // Guard so React StrictMode double-mount or navigation never fires duplicate /auth/me requests
    if (!initialVerifyPromiseRef.current) {
      initialVerifyPromiseRef.current = verifySession(false);
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [verifySession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isOwner: user?.role === "OWNER",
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
