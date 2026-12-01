import type { ReactNode } from "react";

export type BadgeType =
  | "accent-dny"
  | "accent-yukino"
  | "cat"
  | "ready"
  | "queued"
  | "synthesizing"
  | "failed";

export interface BadgeProps {
  type?: BadgeType;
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
  type = "accent-dny",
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

  return <span className={classes}>{children}</span>;
}
