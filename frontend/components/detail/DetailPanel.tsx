"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PlayButton } from "@/components/ui/PlayButton";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import {
  deleteTag,
  fetchTagById,
  resolveApiUrl,
  resynthesizeTag,
} from "@/lib/api";
import { fmtDate, statusLabel } from "@/lib/format";
import type { VoiceTag } from "@/types";

export interface DetailPanelProps {
  tagId: number;
}

export function DetailPanel({ tagId }: DetailPanelProps) {
  const router = useRouter();
  const { authenticated } = useAuth();
  const { toast } = useToast();
  const { playTag, isTagPlaying, playingTagId, closePlayer } = useAudioPlayer();

  const [tag, setTag] = useState<VoiceTag | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTag = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const data = await fetchTagById(tagId);
        setTag(data);
      } catch (err) {
        if (!silent) {
          setTag(null);
          setError(err instanceof Error ? err.message : "标签不存在");
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [tagId]
  );

  useEffect(() => {
    void loadTag(false);
  }, [loadTag]);

  const isWorking =
    tag?.status === "queued" || tag?.status === "synthesizing";

  useEffect(() => {
    if (!isWorking) return;
    const timer = window.setInterval(() => {
      void loadTag(true);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [isWorking, loadTag]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("已复制当前标签路由链接");
    } catch {
      toast(window.location.href);
    }
  };

  const handleResynthesize = async () => {
    if (!tag) return;
    try {
      await resynthesizeTag(tag.id);
      toast("已加入重新合成队列");
      void loadTag(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败");
    }
  };

  const handleConfirmDelete = async () => {
    if (!tag) return;
    setDeleting(true);
    try {
      await deleteTag(tag.id);
      if (playingTagId === tag.id) {
        closePlayer();
      }
      setDeleteOpen(false);
      toast("标签已删除");
      router.push("/wall");
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <section className="vc-stage-card vc-glass">
        <p className="vc-muted">正在加载语音标签详情…</p>
      </section>
    );
  }

  if (error || !tag) {
    return (
      <section className="vc-stage-card vc-glass">
        <h2>找不到该语音标签 (#{tagId})</h2>
        <p className="vc-muted">{error || "标签不存在"}</p>
        <Button variant="primary" href="/wall">
          返回标签墙
        </Button>
      </section>
    );
  }

  const accentType = tag.accent === "yukino" ? "accent-yukino" : "accent-dny";
  const playing = isTagPlaying(tag.id);

  return (
    <>
      <section className="vc-stage-card vc-glass">
        <div className="vc-breadcrumb-row">
          <Button variant="ghost" size="sm" href="/wall">
            ← 返回标签墙
          </Button>
          <div className="vc-detail__badges">
            <Badge type={accentType}>{tag.preset_name}</Badge>
            <Badge type="cat"># {tag.category}</Badge>
            <Badge type={tag.status}>{statusLabel(tag.status)}</Badge>
          </div>
        </div>

        <h1 className="vc-detail__title">{tag.title}</h1>

        {isWorking ? (
          <div className="vc-detail__synth-banner">
            <div className="vc-detail__spinner" />
            <div>
              <strong>
                {tag.status === "synthesizing"
                  ? `Orange Pi 5 正在用 ${tag.preset_short} 合成语音（已耗时 ${
                      tag.live_elapsed_sec || 0
                    }s）…`
                  : `正在队列中等待合成（第 ${tag.queue_position || 1} 位）…`}
              </strong>
              <div className="vc-detail__synth-hint">
                首次合成完成后将自动缓存到香橙派本地，之后任意人点击都可秒播。刷新本页面仍会停留在当前进度。
              </div>
            </div>
          </div>
        ) : null}

        {tag.status === "failed" ? (
          <div className="vc-detail__synth-banner vc-detail__synth-banner--failed">
            <div>
              <strong>合成失败：</strong> {tag.error_msg || "未知错误"}
            </div>
          </div>
        ) : null}

        <div className="vc-detail__text-box">{tag.text}</div>

        <div className="vc-detail__actions">
          <PlayButton
            accent={tag.accent}
            isPlaying={playing}
            disabled={tag.status !== "ready"}
            playLabel="播放语音"
            pauseLabel="暂停播放"
            onClick={() => playTag(tag)}
          />

          {tag.status === "ready" && tag.audio_url ? (
            <Button
              variant="ghost"
              href={resolveApiUrl(tag.audio_url)}
              download={`${tag.title}.wav`}
            >
              下载 WAV
            </Button>
          ) : null}

          <Button variant="ghost" onClick={handleCopyLink}>
            复制本页链接
          </Button>

          {authenticated ? (
            <>
              <Button variant="ghost" href={`/edit/${tag.id}`}>
                编辑标签
              </Button>
              <Button variant="ghost" onClick={handleResynthesize}>
                重新合成
              </Button>
              <Button
                variant="ghost"
                danger
                onClick={() => setDeleteOpen(true)}
              >
                删除
              </Button>
            </>
          ) : null}
        </div>

        <div className="vc-detail__meta-grid">
          <div className="vc-detail__meta-tile">
            <small>选用语音模型</small>
            <strong>{tag.preset_name}</strong>
          </div>
          <div className="vc-detail__meta-tile">
            <small>文本语种 / 语速</small>
            <strong>
              {tag.text_lang} · {Number(tag.speed_factor).toFixed(2)}x
            </strong>
          </div>
          <div className="vc-detail__meta-tile">
            <small>音频时长 / 合成耗时</small>
            <strong>
              {tag.audio_duration ? `${tag.audio_duration.toFixed(2)}s` : "-"}{" "}
              / {tag.synth_seconds ? `${tag.synth_seconds.toFixed(1)}s` : "预缓存"}
            </strong>
          </div>
          <div className="vc-detail__meta-tile">
            <small>更新时间</small>
            <strong>{fmtDate(tag.updated_at)}</strong>
          </div>
        </div>
      </section>

      <Modal
        open={deleteOpen}
        title="确认删除标签"
        onClose={() => !deleting && setDeleteOpen(false)}
        actions={
          <>
            <Button
              variant="ghost"
              disabled={deleting}
              onClick={() => setDeleteOpen(false)}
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
        <p className="vc-muted vc-detail__confirm-text">
          确定删除标签「{tag.title}」吗？删除后对应的缓存音频文件也将一并移除。
        </p>
      </Modal>
    </>
  );
}
