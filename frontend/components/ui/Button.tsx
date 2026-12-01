"use client";

import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";
import type { AccentType } from "@/types";

export type ButtonVariant = "primary" | "ghost" | "pill";
export type ButtonSize = "md" | "sm";

interface BaseButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  danger?: boolean;
  active?: boolean;
  accent?: AccentType;
  className?: string;
  children: ReactNode;
}

type ButtonAsButtonProps = BaseButtonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof BaseButtonProps> & {
    href?: undefined;
    download?: undefined;
  };

type ButtonAsLinkProps = BaseButtonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof BaseButtonProps> & {
    href: string;
    download?: string | boolean;
  };

export type ButtonProps = ButtonAsButtonProps | ButtonAsLinkProps;

export function Button(props: ButtonProps) {
  const {
    variant = "ghost",
    size = "md",
    danger = false,
    active = false,
    accent,
    className = "",
    children,
  } = props;

  const classes = [
    "vc-btn",
    `vc-btn--${variant}`,
    size === "sm" ? "vc-btn--sm" : "",
    danger ? "vc-btn--danger" : "",
    active ? "vc-btn--active" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (typeof props.href === "string") {
    const {
      href,
      download,
      variant: _v,
      size: _s,
      danger: _d,
      active: _a,
      accent: _ac,
      className: _c,
      children: _ch,
      ...anchorRest
    } = props;

    const isExternalOrDownload =
      Boolean(download) || /^https?:\/\//i.test(href);

    if (isExternalOrDownload) {
      return (
        <a
          href={href}
          download={download}
          className={classes}
          data-accent={accent}
          {...anchorRest}
        >
          {children}
        </a>
      );
    }

    return (
      <Link
        href={href}
        className={classes}
        data-accent={accent}
        {...anchorRest}
      >
        {children}
      </Link>
    );
  }

  const {
    type = "button",
    variant: _v,
    size: _s,
    danger: _d,
    active: _a,
    accent: _ac,
    className: _c,
    children: _ch,
    ...buttonRest
  } = props;

  return (
    <button
      type={type}
      className={classes}
      data-accent={accent}
      {...buttonRest}
    >
      {children}
    </button>
  );
}
