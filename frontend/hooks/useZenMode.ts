"use client";

import { useContext } from "react";
import { ZenContext } from "@/contexts/ZenContext";

export function useZenMode() {
  const ctx = useContext(ZenContext);
  if (!ctx) {
    throw new Error("useZenMode must be used within ZenProvider");
  }
  return ctx;
}
