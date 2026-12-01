"use client";

import type { SystemStatus } from "@/types";

export interface AdminTelemetryProps {
  status: SystemStatus;
}

export function AdminTelemetry({ status }: AdminTelemetryProps) {
  return (
    <section className="vc-admin-telemetry">
      <div className="vc-admin-telemetry__card vc-glass">
        <small>运行设备</small>
        <div className="vc-admin-telemetry__num vc-admin-telemetry__num--device">
          {status.device}
        </div>
      </div>
      <div className="vc-admin-telemetry__card vc-glass">
        <small>内存占用</small>
        <div className="vc-admin-telemetry__num">
          {status.ram_used_gb} / {status.ram_total_gb} GB
        </div>
      </div>
      <div className="vc-admin-telemetry__card vc-glass">
        <small>TF 卡剩余空间</small>
        <div className="vc-admin-telemetry__num">{status.disk_free_gb} GB</div>
      </div>
      <div className="vc-admin-telemetry__card vc-glass">
        <small>语音标签 / 合成队列</small>
        <div className="vc-admin-telemetry__num">
          {status.tags_ready} / {status.tags_total} 就绪
        </div>
      </div>
    </section>
  );
}
