"use client";

import { useContext } from "react";
import { PresetContext } from "@/contexts/PresetContext";

export function usePresets() {
  const ctx = useContext(PresetContext);
  if (!ctx) {
    throw new Error("usePresets must be used within PresetProvider");
  }
  return ctx;
}
