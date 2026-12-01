"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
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
import { statusLabel } from "@/lib/format";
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

  const loadedLabels = status.loaded_models.length
    ? status.loaded_models
        .map((g) => (g === "dny_v2pro" ? "dny (v2Pro)" : "雪乃 (v1)"))
        .join(" · ")
    : "尚未常驻（首次合成时自动加载）";

  return (
    <>
      <section className="vc-admin__telemetry-grid">
        <div className="vc-admin__telemetry-card vc-glass">
          <small>运行设备</small>
          <div className="vc-admin__big-num vc-admin__big-num--device">
            {status.device}
          </div>
        </div>
        <div className="vc-admin__telemetry-card vc-glass">
          <small>内存占用</small>
          <div className="vc-admin__big-num">
            {status.ram_used_gb} / {status.ram_total_gb} GB
          </div>
        </div>
        <div className="vc-admin__telemetry-card vc-glass">
          <small>TF 卡剩余空间</small>
          <div className="vc-admin__big-num">{status.disk_free_gb} GB</div>
        </div>
        <div className="vc-admin__telemetry-card vc-glass">
          <small>语音标签 / 合成队列</small>
          <div className="vc-admin__big-num">
            {status.tags_ready} / {status.tags_total} 就绪
          </div>
        </div>
      </section>

      <section className="vc-stage-card vc-glass vc-admin__panel">
        <div className="vc-breadcrumb-row vc-admin__panel-head">
          <h2 className="vc-admin__panel-title">模型驻留与管理员控制</h2>
          {authenticated ? (
            <Button variant="ghost" danger size="sm" onClick={handleLogout}>
              退出管理员登录
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={openLoginModal}>
              登录管理员
            </Button>
          )}
        </div>

        <p className="vc-muted vc-admin__models-note">
          当前内存常驻模型：<strong>{loadedLabels}</strong>
        </p>

        {authenticated ? (
          <div className="vc-admin__actions">
            <Button
              variant="ghost"
              disabled={warmingPreset !== null}
              onClick={() => handleWarmup("dny_normal")}
            >
              预热 dny (中文 v2Pro)
            </Button>
            <Button
              variant="ghost"
              disabled={warmingPreset !== null}
              onClick={() => handleWarmup("yukino_strong")}
            >
              预热雪乃 (日文 v1)
            </Button>
            <Button
              variant="ghost"
              danger
              disabled={unloading}
              onClick={handleUnload}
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

      <section className="vc-glass vc-admin__table-wrap">
        <table className="vc-admin__table">
          <thead>
            <tr>
              <th>#</th>
              <th>标题</th>
              <th>语音模型</th>
              <th>状态</th>
              <th>时长 / 耗时</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {tags.map((tag) => (
              <tr key={tag.id}>
                <td>{tag.id}</td>
                <td>
                  <Link
                    href={`/tag/${tag.id}`}
                    className="vc-admin__title-link"
                  >
                    {tag.title}
                  </Link>
                </td>
                <td>
                  <Badge
                    type={
                      tag.accent === "yukino" ? "accent-yukino" : "accent-dny"
                    }
                  >
                    {tag.preset_short}
                  </Badge>
                </td>
                <td>
                  <Badge type={tag.status}>{statusLabel(tag.status)}</Badge>
                </td>
                <td>
                  {tag.audio_duration
                    ? `${tag.audio_duration.toFixed(1)}s`
                    : "-"}{" "}
                  / {tag.synth_seconds ? `${tag.synth_seconds.toFixed(1)}s` : "缓存"}
                </td>
                <td>
                  <div className="vc-admin__row-actions">
                    {tag.status === "ready" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => playTag(tag)}
                      >
                        播放
                      </Button>
                    ) : null}
                    {authenticated ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          href={`/edit/${tag.id}`}
                        >
                          编辑
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleResynthesize(tag.id)}
                        >
                          重合成
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          danger
                          onClick={() => setDeleteTarget(tag)}
                        >
                          删除
                        </Button>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Modal
        open={Boolean(deleteTarget)}
        title="确认删除标签"
        onClose={() => !deleting && setDeleteTarget(null)}
        actions={
          <>
            <Button
              variant="ghost"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              取消
            </Button>
            <Button
              variant="ghost"
              danger
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting ? "删除中…" : "确认删除"}
            </Button>
          </>
        }
      >
        <p className="vc-muted vc-admin__confirm-text">
          确定删除标签 #{deleteTarget?.id}「{deleteTarget?.title}」吗？
        </p>
      </Modal>
    </>
  );
}
