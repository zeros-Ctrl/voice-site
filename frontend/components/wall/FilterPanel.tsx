"use client";

import { Fragment } from "react";
import { Button } from "@/components/ui/Button";
import { usePresets } from "@/hooks/usePresets";
import type { SystemStatus } from "@/types";

export interface FilterPanelProps {
  status: SystemStatus | null;
  categories: string[];
  voice: string;
  category: string;
  searchQuery: string;
  authenticated: boolean;
  onVoiceChange: (voice: string) => void;
  onCategoryToggle: (category: string) => void;
  onSearchChange: (value: string) => void;
}

export function FilterPanel({
  status,
  categories,
  voice,
  category,
  searchQuery,
  authenticated,
  onVoiceChange,
  onCategoryToggle,
  onSearchChange,
}: FilterPanelProps) {
  const { characters } = usePresets();
  const activeJob = status?.queue?.active_tag_id ?? null;
  const pendingCount = status?.queue?.pending_ids?.length ?? 0;

  return (
    <section className="vc-filter-panel vc-glass">
      <div className="vc-filter-panel__top">
        <div className="vc-filter-panel__title">
          <h1>风铃音声标签墙</h1>
          <p>
            {characters.length > 0 ? (
              <>
                每一张便签都可以用{" "}
                {characters.map((character, index) => (
                  <Fragment key={character.id}>
                    {index > 0
                      ? index === characters.length - 1
                        ? " 或 "
                        : "、"
                      : null}
                    <strong>{character.label}</strong>
                  </Fragment>
                ))}{" "}
                本地模型合成并秒播留存。
              </>
            ) : (
              "每一张便签都可以用本地模型合成并秒播留存。"
            )}
          </p>
        </div>

        <div className="vc-filter-panel__stats">
          <span className="vc-filter-panel__stat-chip">
            共 {status?.tags_total ?? 0} 条标签 · {status?.tags_ready ?? 0}{" "}
            条秒播
          </span>
          {activeJob ? (
            <span className="vc-filter-panel__stat-chip">
              ⏳ 标签 #{activeJob} 合成中 (
              {status?.queue.active_elapsed_sec ?? 0}s)
              {pendingCount ? ` · 队列 +${pendingCount}` : ""}
            </span>
          ) : (
            <span className="vc-filter-panel__stat-chip">
              ● Orange Pi 5 待命中
            </span>
          )}
        </div>
      </div>

      <div className="vc-filter-panel__bar">
        <div className="vc-filter-panel__pills">
          <Button
            variant="pill"
            active={voice === ""}
            onClick={() => onVoiceChange("")}
          >
            全部角色
          </Button>
          {characters.map((character) => (
            <Button
              key={character.id}
              variant="pill"
              accent={character.accent}
              active={voice === character.id}
              onClick={() => onVoiceChange(character.id)}
            >
              {character.label}
            </Button>
          ))}
          {categories.map((cat) => (
            <Button
              key={cat}
              variant="pill"
              active={category === cat}
              onClick={() => onCategoryToggle(cat)}
            >
              # {cat}
            </Button>
          ))}
        </div>

        <div className="vc-filter-panel__search">
          <input
            type="search"
            value={searchQuery}
            placeholder="搜索标签标题或正文…"
            aria-label="搜索标签标题或正文"
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {authenticated ? (
            <Button variant="primary" size="sm" href="/compose">
              + 贴标签
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
