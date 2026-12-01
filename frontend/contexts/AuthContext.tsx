"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  fetchAuthMe,
  fetchPresets,
  loginAdmin,
  logoutAdmin,
} from "@/lib/api";
import type { VoicePreset } from "@/types";

export interface AuthContextValue {
  authenticated: boolean;
  authReady: boolean;
  presets: VoicePreset[];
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
  const [presets, setPresets] = useState<VoicePreset[]>([]);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const refreshAuth = useCallback(async () => {
    try {
      const [me, presetsData] = await Promise.all([
        fetchAuthMe(),
        fetchPresets(),
      ]);
      setAuthenticated(Boolean(me.authenticated));
      setPresets(presetsData.presets || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("Bootstrap warning:", msg);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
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
        presets,
        loginModalOpen,
        setAuthenticated,
        openLoginModal,
        closeLoginModal,
        login,
        logout,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
