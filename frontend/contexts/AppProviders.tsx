"use client";

import type { ReactNode } from "react";
import { AudioPlayerProvider } from "@/contexts/AudioPlayerContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { PresetProvider } from "@/contexts/PresetContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { ZenProvider } from "@/contexts/ZenContext";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ZenProvider>
        <AuthProvider>
          <PresetProvider>
            <AudioPlayerProvider>{children}</AudioPlayerProvider>
          </PresetProvider>
        </AuthProvider>
      </ZenProvider>
    </ToastProvider>
  );
}
