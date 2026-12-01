"use client";

import { Button } from "@/components/ui/Button";
import { usePresets } from "@/hooks/usePresets";

export interface AdminModelControlProps {
  loadedModels: string[];
  authenticated: boolean;
  warmingPreset: string | null;
  unloading: boolean;
  onLogin: () => void;
  onLogout: () => void;
  onWarmup: (presetId: string) => void;
  onUnload: () => void;
}

export function AdminModelControl({
  loadedModels,
  authenticated,
  warmingPreset,
  unloading,
  onLogin,
  onLogout,
  onWarmup,
  onUnload,
}: AdminModelControlProps) {
  const { modelGroups, getModelGroupLabel } = usePresets();

  const loadedLabels = loadedModels.length
    ? loadedModels.map((groupId) => getModelGroupLabel(groupId)).join(" · ")
    : "尚未常驻（首次合成时自动加载）";

  return (
    <section className="vc-stage-card vc-glass vc-admin-models">
      <div className="vc-breadcrumb-row vc-admin-models__head">
        <h2 className="vc-admin-models__title">模型驻留与管理员控制</h2>
        {authenticated ? (
          <Button variant="ghost" danger size="sm" onClick={onLogout}>
            退出管理员登录
          </Button>
        ) : (
          <Button variant="primary" size="sm" onClick={onLogin}>
            登录管理员
          </Button>
        )}
      </div>

      <p className="vc-muted vc-admin-models__note">
        当前内存常驻模型：<strong>{loadedLabels}</strong>
      </p>

      {authenticated ? (
        <div className="vc-admin-models__actions">
          {modelGroups.map((group) => (
            <Button
              key={group.id}
              variant="ghost"
              disabled={warmingPreset !== null}
              onClick={() => onWarmup(group.default_preset_id)}
            >
              预热 {group.label}
            </Button>
          ))}
          <Button
            variant="ghost"
            danger
            disabled={unloading}
            onClick={onUnload}
          >
            释放常驻模型内存
          </Button>
          <Button variant="primary" size="sm" href="/compose">
            + 贴新标签
          </Button>
        </div>
      ) : (
        <p className="vc-muted">
          登录后可在此管理标签、预热或释放香橙派内存中的语音模型。
        </p>
      )}
    </section>
  );
}
