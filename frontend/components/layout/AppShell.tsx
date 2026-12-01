"use client";

import type { ReactNode } from "react";
import { LoginModal } from "@/components/layout/LoginModal";
import { Topbar } from "@/components/layout/Topbar";
import { AudioPlayer } from "@/components/player/AudioPlayer";
import { ToastContainer } from "@/components/ui/Toast";
import { useZenMode } from "@/hooks/useZenMode";

export function AppShell({ children }: { children: ReactNode }) {
  const { isZenMode, exitZenMode } = useZenMode();

  return (
    <>
      <div className="vc-bg-wallpaper" aria-hidden="true" />
      <div className="vc-bg-scrim" aria-hidden="true" />

      <div className="vc-app-shell">
        <Topbar />
        <main className="vc-main-container">{children}</main>
      </div>

      {isZenMode ? (
        <button
          type="button"
          className="vc-zen-restore vc-glass"
          onClick={exitZenMode}
        >
          返回音声墙
        </button>
      ) : null}

      <AudioPlayer />
      <LoginModal />
      <ToastContainer />
    </>
  );
}
