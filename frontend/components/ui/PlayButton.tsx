"use client";

import type { AccentType } from "@/types";

export interface PlayButtonProps {
  accent?: AccentType;
  isPlaying: boolean;
  disabled?: boolean;
  playLabel?: string;
  pauseLabel?: string;
  disabledLabel?: string;
  onClick: () => void;
  className?: string;
}

export function PlayButton({
  accent = "dny",
  isPlaying,
  disabled = false,
  playLabel = "朗读播放",
  pauseLabel = "暂停",
  disabledLabel,
  onClick,
  className = "",
}: PlayButtonProps) {
  const classes = [
    "vc-play-btn",
    accent === "yukino" ? "vc-play-btn--yukino" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={classes}
      disabled={disabled}
      onClick={onClick}
    >
      {isPlaying && !disabled ? (
        <>
          <span className="vc-play-btn__eq" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>{pauseLabel}</span>
        </>
      ) : (
        <>
          <span aria-hidden="true">▶</span>
          <span>{disabled && disabledLabel ? disabledLabel : playLabel}</span>
        </>
      )}
    </button>
  );
}
