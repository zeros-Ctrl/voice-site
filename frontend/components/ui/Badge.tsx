"use client";

import type { ReactNode } from "react";
import type { AccentType, TagStatus } from "@/types";

export type BadgeType = "accent" | "cat" | TagStatus;

export interface BadgeProps {
  type?: BadgeType;
  accent?: AccentType;
  className?: string;
  children: ReactNode;
}

const STATUS_TYPES = new Set<BadgeType>([
  "ready",
  "queued",
  "synthesizing",
  "failed",
]);

export function Badge({
  type = "accent",
  accent = "sky",
  className = "",
  children,
}: BadgeProps) {
  const isStatus = STATUS_TYPES.has(type);
  const classes = [
    "vc-badge",
    isStatus ? "vc-badge--status" : "",
    `vc-badge--${type}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={classes}
      data-accent={type === "accent" ? accent : undefined}
    >
      {children}
    </span>
  );
}
