"use client";

import type { ReactNode } from "react";
import { AudioPlayerProvider } from "@/contexts/AudioPlayerContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { ZenProvider } from "@/contexts/ZenContext";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ZenProvider>
        <AuthProvider>
          <AudioPlayerProvider>{children}</AudioPlayerProvider>
        </AuthProvider>
      </ZenProvider>
    </ToastProvider>
  );
}
