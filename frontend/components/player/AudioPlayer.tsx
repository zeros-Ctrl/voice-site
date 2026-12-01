"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { fmtTime } from "@/lib/format";

export function AudioPlayer() {
  const {
    audioRef,
    currentTag,
    isPlaying,
    currentTime,
    duration,
    progressPercent,
    audioSrc,
    togglePlay,
    seekPercent,
    closePlayer,
    handleAudioPlay,
    handleAudioPause,
    handleAudioEnded,
    handleAudioTimeUpdate,
    handleAudioLoadedMetadata,
  } = useAudioPlayer();

  return (
    <>
      {currentTag ? (
        <div className="vc-player-bar vc-glass">
          <div className="vc-player-bar__inner">
            <button
              type="button"
              className="vc-player-bar__play-btn"
              aria-label="播放/暂停"
              onClick={togglePlay}
            >
              <span>{isPlaying ? "❚❚" : "▶"}</span>
            </button>

            <div className="vc-player-bar__meta">
              <div className="vc-player-bar__title-row">
                <Badge
                  type={
                    currentTag.accent === "yukino"
                      ? "accent-yukino"
                      : "accent-dny"
                  }
                >
                  {currentTag.preset_short || currentTag.voice_preset}
                </Badge>
                <Link
                  href={`/tag/${currentTag.id}`}
                  className="vc-player-bar__title"
                >
                  {currentTag.title}
                </Link>
              </div>
              <div className="vc-player-bar__progress-row">
                <span>{fmtTime(currentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.1}
                  value={progressPercent}
                  aria-label="播放进度"
                  onChange={(e) => seekPercent(Number(e.target.value))}
                />
                <span>{fmtTime(duration)}</span>
              </div>
            </div>

            <div className="vc-player-bar__right">
              <Button
                variant="ghost"
                size="sm"
                href={audioSrc}
                download={`${currentTag.title}.wav`}
                title="下载音频"
              >
                下载
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="关闭播放器"
                onClick={closePlayer}
              >
                ✕
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={handleAudioPlay}
        onPause={handleAudioPause}
        onEnded={handleAudioEnded}
        onTimeUpdate={handleAudioTimeUpdate}
        onLoadedMetadata={handleAudioLoadedMetadata}
      />
    </>
  );
}
