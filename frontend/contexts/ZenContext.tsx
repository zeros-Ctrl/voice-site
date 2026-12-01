"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface ZenContextValue {
  isZenMode: boolean;
  enterZenMode: () => void;
  exitZenMode: () => void;
  toggleZenMode: () => void;
}

export const ZenContext = createContext<ZenContextValue | null>(null);

export function ZenProvider({ children }: { children: ReactNode }) {
  const [isZenMode, setIsZenMode] = useState(false);

  useEffect(() => {
    if (isZenMode) {
      document.body.classList.add("zen-mode");
    } else {
      document.body.classList.remove("zen-mode");
    }
    return () => {
      document.body.classList.remove("zen-mode");
    };
  }, [isZenMode]);

  const enterZenMode = useCallback(() => setIsZenMode(true), []);
  const exitZenMode = useCallback(() => setIsZenMode(false), []);
  const toggleZenMode = useCallback(() => setIsZenMode((v) => !v), []);

  return (
    <ZenContext.Provider
      value={{ isZenMode, enterZenMode, exitZenMode, toggleZenMode }}
    >
      {children}
    </ZenContext.Provider>
  );
}
