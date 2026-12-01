"use client";

import {
  createContext,
  useCallback,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useToast } from "@/hooks/useToast";
import { resolveApiUrl } from "@/lib/api";
import type { VoiceTag } from "@/types";

export interface AudioPlayerContextValue {
  audioRef: RefObject<HTMLAudioElement | null>;
  currentTag: VoiceTag | null;
  playingTagId: number | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  progressPercent: number;
  audioSrc: string;
  playTag: (tag: VoiceTag) => void;
  togglePlay: () => void;
  seekPercent: (percent: number) => void;
  closePlayer: () => void;
  isTagPlaying: (tagId: number) => boolean;
  handleAudioPlay: () => void;
  handleAudioPause: () => void;
  handleAudioEnded: () => void;
  handleAudioTimeUpdate: () => void;
  handleAudioLoadedMetadata: () => void;
}

export const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(
  null
);

export function AudioPlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { toast } = useToast();

  const [currentTag, setCurrentTag] = useState<VoiceTag | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const audioSrc = currentTag?.audio_url
    ? resolveApiUrl(currentTag.audio_url)
    : "";

  const playTag = useCallback(
    (tag: VoiceTag) => {
      if (!tag || tag.status !== "ready" || !tag.audio_url) {
        toast("该标签音频尚未合成就绪");
        return;
      }

      const audioEl = audioRef.current;
      if (!audioEl) return;

      const resolvedUrl = resolveApiUrl(tag.audio_url);

      if (currentTag?.id === tag.id && audioEl.src) {
        if (audioEl.paused) {
          audioEl.play().catch(() => {});
        } else {
          audioEl.pause();
        }
        return;
      }

      setCurrentTag(tag);
      setCurrentTime(0);
      setDuration(tag.audio_duration || 0);

      audioEl.src = resolvedUrl;
      audioEl.currentTime = 0;
      audioEl.play().catch((err) => {
        toast("浏览器拦截了自动播放，请再次点击播放按钮");
        console.warn(err);
      });
    },
    [currentTag?.id, toast]
  );

  const togglePlay = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !audioEl.src) return;
    if (audioEl.paused) {
      audioEl.play().catch(() => {});
    } else {
      audioEl.pause();
    }
  }, []);

  const seekPercent = useCallback((percent: number) => {
    const audioEl = audioRef.current;
    if (!audioEl || !audioEl.duration || Number.isNaN(audioEl.duration)) return;
    const nextTime = (percent / 100) * audioEl.duration;
    audioEl.currentTime = nextTime;
    setCurrentTime(nextTime);
  }, []);

  const closePlayer = useCallback(() => {
    const audioEl = audioRef.current;
    if (audioEl) {
      audioEl.pause();
      audioEl.removeAttribute("src");
      audioEl.load();
    }
    setCurrentTag(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const isTagPlaying = useCallback(
    (tagId: number) => currentTag?.id === tagId && isPlaying,
    [currentTag?.id, isPlaying]
  );

  const handleAudioPlay = useCallback(() => setIsPlaying(true), []);
  const handleAudioPause = useCallback(() => setIsPlaying(false), []);
  const handleAudioEnded = useCallback(() => setIsPlaying(false), []);

  const handleAudioTimeUpdate = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (audioEl.duration && !Number.isNaN(audioEl.duration)) {
      setCurrentTime(audioEl.currentTime);
      setDuration(audioEl.duration);
    }
  }, []);

  const handleAudioLoadedMetadata = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (audioEl.duration && !Number.isNaN(audioEl.duration)) {
      setDuration(audioEl.duration);
    }
  }, []);

  const progressPercent =
    duration > 0 ? Number(((currentTime / duration) * 100).toFixed(1)) : 0;

  return (
    <AudioPlayerContext.Provider
      value={{
        audioRef,
        currentTag,
        playingTagId: currentTag?.id ?? null,
        isPlaying,
        currentTime,
        duration,
        progressPercent,
        audioSrc,
        playTag,
        togglePlay,
        seekPercent,
        closePlayer,
        isTagPlaying,
        handleAudioPlay,
        handleAudioPause,
        handleAudioEnded,
        handleAudioTimeUpdate,
        handleAudioLoadedMetadata,
      }}
    >
      {children}
    </AudioPlayerContext.Provider>
  );
}
