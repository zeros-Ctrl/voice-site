"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminModelControl } from "@/components/admin/AdminModelControl";
import { AdminTagTable } from "@/components/admin/AdminTagTable";
import { AdminTelemetry } from "@/components/admin/AdminTelemetry";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import {
  deleteTag,
  fetchStatus,
  fetchTags,
  resynthesizeTag,
  unloadModels,
  warmupModel,
} from "@/lib/api";
import type { SystemStatus, VoiceTag } from "@/types";

export function AdminDashboard() {
  const { authenticated, setAuthenticated, openLoginModal, logout } = useAuth();
  const { toast } = useToast();
  const { playTag, playingTagId, closePlayer } = useAudioPlayer();

  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [tags, setTags] = useState<VoiceTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [warmingPreset, setWarmingPreset] = useState<string | null>(null);
  const [unloading, setUnloading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<VoiceTag | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAdminData = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const [st, listData] = await Promise.all([fetchStatus(), fetchTags()]);
        setStatus(st);
        setTags(listData.tags || []);
        setAuthenticated(Boolean(st.authenticated));
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "加载管理状态失败");
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [setAuthenticated]
  );

  useEffect(() => {
    void loadAdminData(false);
  }, [loadAdminData, authenticated]);

  const handleLogout = async () => {
    try {
      await logout();
      toast("已退出管理员登录");
      void loadAdminData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "退出失败");
    }
  };

  const handleWarmup = async (presetId: string) => {
    setWarmingPreset(presetId);
    toast("正在香橙派内存中加载模型，请稍候…");
    try {
      const res = await warmupModel(presetId);
      toast(`模型加载完成（耗时 ${res.load_seconds}s）`);
      await loadAdminData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "模型预热失败");
    } finally {
      setWarmingPreset(null);
    }
  };

  const handleUnload = async () => {
    setUnloading(true);
    try {
      await unloadModels();
      toast("已释放常驻模型内存");
      await loadAdminData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "释放模型失败");
    } finally {
      setUnloading(false);
    }
  };

  const handleResynthesize = async (id: number) => {
    try {
      await resynthesizeTag(id);
      toast("已加入重新合成队列");
      await loadAdminData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTag(deleteTarget.id);
      if (playingTagId === deleteTarget.id) {
        closePlayer();
      }
      setDeleteTarget(null);
      toast("已删除");
      await loadAdminData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <section className="vc-stage-card vc-glass">
        <p className="vc-muted">正在加载系统遥测与标签列表…</p>
      </section>
    );
  }

  if (error || !status) {
    return (
      <section className="vc-stage-card vc-glass">
        <h2>无法加载系统状态</h2>
        <p className="vc-muted">{error || "请检查后端服务是否启动"}</p>
      </section>
    );
  }

  return (
    <div className="vc-admin-dashboard">
      <AdminTelemetry status={status} />

      <AdminModelControl
        loadedModels={status.loaded_models}
        authenticated={authenticated}
        warmingPreset={warmingPreset}
        unloading={unloading}
        onLogin={openLoginModal}
        onLogout={handleLogout}
        onWarmup={handleWarmup}
        onUnload={handleUnload}
      />

      <AdminTagTable
        tags={tags}
        authenticated={authenticated}
        onPlay={playTag}
        onResynthesize={handleResynthesize}
        onRequestDelete={setDeleteTarget}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="确认删除标签"
        message={
          deleteTarget
            ? `确定删除标签 #${deleteTarget.id}「${deleteTarget.title}」吗？`
            : ""
        }
        confirmLabel="确认删除"
        pendingLabel="删除中…"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
