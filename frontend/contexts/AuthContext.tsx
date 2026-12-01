"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { fetchAuthMe, loginAdmin, logoutAdmin } from "@/lib/api";

export interface AuthContextValue {
  authenticated: boolean;
  authReady: boolean;
  loginModalOpen: boolean;
  setAuthenticated: (value: boolean) => void;
  openLoginModal: () => void;
  closeLoginModal: () => void;
  login: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const refreshAuth = useCallback(async (signal?: AbortSignal) => {
    try {
      const me = await fetchAuthMe({ signal });
      setAuthenticated(Boolean(me.authenticated));
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("Auth bootstrap warning:", msg);
    } finally {
      if (!signal?.aborted) {
        setAuthReady(true);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshAuth(controller.signal);
    return () => controller.abort();
  }, [refreshAuth]);

  const openLoginModal = useCallback(() => setLoginModalOpen(true), []);
  const closeLoginModal = useCallback(() => setLoginModalOpen(false), []);

  const login = useCallback(async (password: string) => {
    await loginAdmin(password);
    setAuthenticated(true);
    setLoginModalOpen(false);
  }, []);

  const logout = useCallback(async () => {
    await logoutAdmin();
    setAuthenticated(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authenticated,
        authReady,
        loginModalOpen,
        setAuthenticated,
        openLoginModal,
        closeLoginModal,
        login,
        logout,
        refreshAuth: () => refreshAuth(),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
