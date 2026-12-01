"use client";

import { useToast } from "@/hooks/useToast";

export function ToastContainer() {
  const { toasts } = useToast();

  return (
    <div className="vc-toast-root" aria-live="polite">
      {toasts.map((item) => (
        <div
          key={item.id}
          className={`vc-toast ${item.closing ? "vc-toast--closing" : ""}`.trim()}
        >
          {item.message}
        </div>
      ))}
    </div>
  );
}
