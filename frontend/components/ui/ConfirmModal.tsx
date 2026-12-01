"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "确认",
  pendingLabel = "处理中…",
  cancelLabel = "取消",
  danger = false,
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={() => !loading && onCancel()}
      actions={
        <>
          <Button variant="ghost" disabled={loading} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? "ghost" : "primary"}
            danger={danger}
            disabled={loading}
            onClick={onConfirm}
          >
            {loading ? pendingLabel : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="vc-muted vc-confirm-modal__text">{message}</p>
    </Modal>
  );
}
