"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PlayButton } from "@/components/ui/PlayButton";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { statusLabel } from "@/lib/format";
import type { VoiceTag } from "@/types";

export interface TagCardProps {
  tag: VoiceTag;
}

export function TagCard({ tag }: TagCardProps) {
  const { playTag, isTagPlaying } = useAudioPlayer();
  const playing = isTagPlaying(tag.id);
  const isReady = tag.status === "ready";
  const accentType = tag.accent === "yukino" ? "accent-yukino" : "accent-dny";

  const cardClasses = [
    "vc-tag-card",
    "vc-glass",
    tag.accent === "yukino" ? "vc-tag-card--yukino" : "",
    playing ? "vc-tag-card--playing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article className={cardClasses}>
      <div>
        <div className="vc-tag-card__head">
          <div className="vc-tag-card__badges">
            <Badge type={accentType}>{tag.preset_short}</Badge>
            <Badge type="cat">{tag.category}</Badge>
          </div>
          <Badge type={tag.status}>{statusLabel(tag.status)}</Badge>
        </div>

        <Link href={`/tag/${tag.id}`} className="vc-tag-card__title">
          {tag.title}
        </Link>
        <p className="vc-tag-card__text">{tag.text}</p>
      </div>

      <div className="vc-tag-card__foot">
        <PlayButton
          accent={tag.accent}
          isPlaying={playing}
          disabled={!isReady}
          playLabel="朗读播放"
          pauseLabel="暂停"
          disabledLabel={statusLabel(tag.status)}
          onClick={() => playTag(tag)}
        />

        <div className="vc-tag-card__meta-right">
          {tag.audio_duration ? (
            <span>{tag.audio_duration.toFixed(1)}s</span>
          ) : null}
          <Button variant="ghost" size="sm" href={`/tag/${tag.id}`}>
            详情
          </Button>
        </div>
      </div>
    </article>
  );
}
