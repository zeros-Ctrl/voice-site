"use client";

import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { usePresets } from "@/hooks/usePresets";
import { useToast } from "@/hooks/useToast";
import { createTag, fetchTagById, updateTag } from "@/lib/api";
import type { VoiceTag } from "@/types";

const QUICK_CATEGORIES = ["日常", "语录", "问候", "日文", "提醒", "故事"];

export interface ComposeFormProps {
  editId?: number | null;
}

export function ComposeForm({ editId = null }: ComposeFormProps) {
  const router = useRouter();
  const { authenticated, authReady, openLoginModal } = useAuth();
  const { presets, modelGroups, defaultPresetId, getPresetById } = usePresets();
  const { toast } = useToast();

  const [editing, setEditing] = useState<VoiceTag | null>(null);
  const [loadingTag, setLoadingTag] = useState(Boolean(editId));

  const [selectedPreset, setSelectedPreset] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("日常");
  const [text, setText] = useState("");
  const [textLang, setTextLang] = useState("zh");
  const [speedFactor, setSpeedFactor] = useState(1.0);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Initialize edit draft strictly on editId / authenticated changes so late preset loading
  // never re-fetches and overwrites unsaved user input.
  useEffect(() => {
    if (!editId) {
      setEditing(null);
      setLoadingTag(false);
      return;
    }
    if (!authenticated) {
      setLoadingTag(false);
      return;
    }

    const controller = new AbortController();
    setLoadingTag(true);
    fetchTagById(editId, { signal: controller.signal })
      .then((tag) => {
        if (controller.signal.aborted || tag.id !== editId) return;
        setEditing(tag);
        setSelectedPreset(tag.voice_preset || "");
        setTitle(tag.title || "");
        setCategory(tag.category || "日常");
        setText(tag.text || "");
        setTextLang(tag.text_lang || "zh");
        setSpeedFactor(Number(tag.speed_factor || 1.0));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        toast(err instanceof Error ? err.message : "加载标签失败");
        router.push("/wall");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTag(false);
      });

    return () => {
      controller.abort();
    };
  }, [editId, authenticated, router, toast]);

  // Preset fallback only adjusts the preset selection (and default lang when creating);
  // never touches user-edited title/text/category fields.
  useEffect(() => {
    if (presets.length === 0) return;

    if (editId) {
      if (!loadingTag && editing && !selectedPreset && defaultPresetId) {
        setSelectedPreset(defaultPresetId);
      }
      return;
    }

    const match = selectedPreset ? getPresetById(selectedPreset) : undefined;
    if (!match) {
      const first = presets[0];
      setSelectedPreset(first.id);
      setTextLang(first.default_text_lang || "zh");
    }
  }, [
    editId,
    loadingTag,
    editing,
    presets,
    selectedPreset,
    defaultPresetId,
    getPresetById,
  ]);

  if (!authReady) {
    return (
      <section className="vc-stage-card vc-glass">
        <p className="vc-muted">正在检查管理员登录状态…</p>
      </section>
    );
  }

  if (!authenticated) {
    return (
      <section className="vc-stage-card vc-glass vc-compose__auth-gate">
        <h2>贴新标签需要管理员登录</h2>
        <p className="vc-muted">
          为避免公网访问时被随意触发 CPU 语音合成，新建与编辑标签需先验证管理员密码。
        </p>
        <Button
          variant="primary"
          className="vc-compose__auth-btn"
          onClick={openLoginModal}
        >
          输入管理员密码登录
        </Button>
      </section>
    );
  }

  if (loadingTag) {
    return (
      <section className="vc-stage-card vc-glass">
        <p className="vc-muted">正在加载待编辑标签…</p>
      </section>
    );
  }

  const handleSelectPreset = (presetId: string) => {
    setSelectedPreset(presetId);
    const preset = getPresetById(presetId);
    if (preset) {
      setTextLang(preset.default_text_lang);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const resolvedPreset = selectedPreset || defaultPresetId;
    if (!resolvedPreset) {
      setError("尚未加载可用语音预设，请稍后重试");
      return;
    }

    setError("");
    setSubmitting(true);

    const payload = {
      title: title.trim(),
      text: text.trim(),
      voice_preset: resolvedPreset,
      text_lang: textLang,
      speed_factor: speedFactor,
      category: category.trim() || "日常",
    };

    try {
      const saved = editing
        ? await updateTag(editing.id, payload)
        : await createTag(payload);
      toast(editing ? "标签已保存" : "标签已贴出，香橙派开始合成语音…");
      router.push(`/tag/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失败");
      setSubmitting(false);
    }
  };

  const backHref = editing ? `/tag/${editing.id}` : "/wall";

  return (
    <section className="vc-stage-card vc-glass">
      <div className="vc-breadcrumb-row">
        <Button variant="ghost" size="sm" href={backHref}>
          ← 返回
        </Button>
        <Badge type="cat">
          {editing ? `编辑标签 #${editing.id}` : "新建语音标签"}
        </Badge>
      </div>

      <h2 className="vc-compose__title">
        {editing ? "编辑文字标签" : "贴一张新语音标签"}
      </h2>
      <p className="vc-muted vc-compose__subtitle">
        {modelGroups.length > 0 ? (
          <>
            请手动选择使用{" "}
            {modelGroups.map((group, index) => (
              <Fragment key={group.id}>
                {index > 0
                  ? index === modelGroups.length - 1
                    ? " 或 "
                    : "、"
                  : null}
                <strong>{group.label}</strong>
              </Fragment>
            ))}
            ，提交后香橙派会自动在后台合成并缓存音频。
          </>
        ) : (
          "请手动选择语音模型与语气，提交后香橙派会自动在后台合成并缓存音频。"
        )}
      </p>

      <form className="vc-compose__form" onSubmit={handleSubmit}>
        <div className="vc-compose__field">
          <span>1. 手动选择语音模型与语气</span>
          <div className="vc-compose__preset-grid">
            {presets.map((preset) => {
              const isSelected = preset.id === selectedPreset;
              const cardClasses = [
                "vc-compose__preset-card",
                isSelected ? "vc-compose__preset-card--selected" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <button
                  key={preset.id}
                  type="button"
                  className={cardClasses}
                  data-accent={preset.accent}
                  onClick={() => handleSelectPreset(preset.id)}
                >
                  <Badge type="accent" accent={preset.accent}>
                    {preset.badge}
                  </Badge>
                  <strong>{preset.name}</strong>
                  <p>{preset.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="vc-compose__row">
          <label className="vc-compose__field">
            <span>2. 标签标题（可选，留空自动提取）</span>
            <input
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：晚安留言 / 早安问候"
            />
          </label>

          <label className="vc-compose__field">
            <span>3. 分类标签</span>
            <input
              type="text"
              maxLength={24}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="日常 / 语录 / 日文 / 提醒"
            />
            <div className="vc-compose__chip-row">
              {QUICK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="vc-compose__mini-chip"
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </label>
        </div>

        <label className="vc-compose__field">
          <span>4. 朗读正文（最多 600 字）</span>
          <textarea
            maxLength={600}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="在这里贴入想让模型朗读的中文或日文文本…"
          />
          <div className="vc-compose__char-row">
            <span>{text.length} / 600 字</span>
            <span>香橙派 CPU 首次合成约需 15～35 秒，合成后永久缓存秒播</span>
          </div>
        </label>

        <div className="vc-compose__row">
          <label className="vc-compose__field">
            <span>文本语种（随所选模型自动匹配，可手动覆盖）</span>
            <select
              value={textLang}
              onChange={(e) => setTextLang(e.target.value)}
            >
              <option value="zh">中文 / 中英混合 (zh)</option>
              <option value="ja">日文 / 日英混合 (ja)</option>
              <option value="en">英文 (en)</option>
              <option value="auto">多语种自动切分 (auto)</option>
            </select>
          </label>

          <label className="vc-compose__field">
            <span>
              朗读语速：<strong>{speedFactor.toFixed(2)}x</strong>
            </span>
            <input
              type="range"
              min={0.8}
              max={1.3}
              step={0.05}
              value={speedFactor}
              className="vc-compose__speed-range"
              onChange={(e) => setSpeedFactor(Number(e.target.value))}
            />
          </label>
        </div>

        {error ? <div className="vc-form-error">{error}</div> : null}

        <div className="vc-compose__actions">
          <Button variant="ghost" href={backHref}>
            取消
          </Button>
          <Button variant="primary" type="submit" disabled={submitting}>
            {editing ? "保存并更新语音" : "贴上标签并合成语音"}
          </Button>
        </div>
      </form>
    </section>
  );
}
