import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AppProviders } from "@/contexts/AppProviders";
import "./globals.css";

export const metadata: Metadata = {
  title: "风铃音声墙 · Voice Chimes",
  description: "Orange Pi 5 本地语音模型音声标签墙",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
