"use client";

import { useEffect, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  actions,
  className = "",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleBackdropClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="vc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={handleBackdropClick}
    >
      <div className={`vc-modal__card vc-glass ${className}`.trim()}>
        <div className="vc-modal__header">
          <h3 className="vc-modal__title">{title}</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="关闭弹窗"
          >
            ✕
          </Button>
        </div>
        <div className="vc-modal__body">{children}</div>
        {actions ? <div className="vc-modal__actions">{actions}</div> : null}
      </div>
    </div>
  );
}
