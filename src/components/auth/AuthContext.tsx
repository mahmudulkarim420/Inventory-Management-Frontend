"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { authService, AuthUser } from "@/services/backend";

interface AuthContextValue {
  user: AuthUser | null;
  isOwner: boolean;
  loading: boolean;
  refreshAuth: () => Promise<AuthUser | null>;
  setAuthUser: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isOwner: false,
  loading: true,
  refreshAuth: async () => null,
  setAuthUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await authService.getMe();
      const nextUser = res.data ?? null;
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    authService
      .getMe()
      .then((res) => {
        if (!active) return;
        setUser(res.data ?? null);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isOwner: user?.role === "OWNER",
        loading,
        refreshAuth,
        setAuthUser: setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
