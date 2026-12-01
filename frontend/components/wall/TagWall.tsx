"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FilterPanel } from "@/components/wall/FilterPanel";
import { TagCard } from "@/components/wall/TagCard";
import { useAuth } from "@/hooks/useAuth";
import { fetchStatus, fetchTags } from "@/lib/api";
import type { SystemStatus, VoiceTag } from "@/types";

export function TagWall() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authenticated, setAuthenticated } = useAuth();

  const voice = searchParams.get("voice") || "";
  const category = searchParams.get("category") || "";
  const q = searchParams.get("q") || "";

  const [searchInput, setSearchInput] = useState(q);
  const [tags, setTags] = useState<VoiceTag[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const searchTimerRef = useRef<number | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const loadWall = useCallback(
    async (silent = false) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const seq = ++requestSeqRef.current;

      if (!silent) {
        setLoading(true);
        setError("");
      }
      try {
        const [listData, st] = await Promise.all([
          fetchTags({ voice, category, q }, { signal: controller.signal }),
          fetchStatus({ signal: controller.signal }),
        ]);
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        setTags(listData.tags || []);
        setCategories(listData.categories || []);
        setStatus(st);
        setAuthenticated(Boolean(st.authenticated));
      } catch (err) {
        if (
          controller.signal.aborted ||
          seq !== requestSeqRef.current ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        if (!silent) {
          setError(err instanceof Error ? err.message : "加载标签墙失败");
        }
      } finally {
        if (
          !silent &&
          !controller.signal.aborted &&
          seq === requestSeqRef.current
        ) {
          setLoading(false);
        }
      }
    },
    [voice, category, q, setAuthenticated]
  );

  useEffect(() => {
    void loadWall(false);
    return () => {
      activeAbortRef.current?.abort();
    };
  }, [loadWall]);

  const hasPending = tags.some(
    (t) => t.status === "queued" || t.status === "synthesizing"
  );

  // Serial polling: wait for each in-flight poll to finish before scheduling the next tick.
  useEffect(() => {
    if (!hasPending) return;
    let cancelled = false;
    let timerId: number | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      timerId = window.setTimeout(async () => {
        if (cancelled) return;
        await loadWall(true);
        scheduleNext();
      }, 3000);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [hasPending, loadWall]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  const navigateWithParams = useCallback(
    (mutate: (params: URLSearchParams) => void, replace = false) => {
      const next = new URLSearchParams(searchParams.toString());
      mutate(next);
      const qs = next.toString();
      const target = qs ? `/wall?${qs}` : "/wall";
      if (replace) {
        router.replace(target);
      } else {
        router.push(target);
      }
    },
    [router, searchParams]
  );

  const handleVoiceChange = useCallback(
    (nextVoice: string) => {
      navigateWithParams((params) => {
        if (nextVoice) params.set("voice", nextVoice);
        else params.delete("voice");
      });
    },
    [navigateWithParams]
  );

  const handleCategoryToggle = useCallback(
    (nextCat: string) => {
      navigateWithParams((params) => {
        if (params.get("category") === nextCat) params.delete("category");
        else params.set("category", nextCat);
      });
    },
    [navigateWithParams]
  );

  const handleSearchChange = useCallback(
    (val: string) => {
      setSearchInput(val);
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
      searchTimerRef.current = window.setTimeout(() => {
        const trimmed = val.trim();
        navigateWithParams((params) => {
          if (trimmed) params.set("q", trimmed);
          else params.delete("q");
        }, true);
      }, 320);
    },
    [navigateWithParams]
  );

  return (
    <>
      <FilterPanel
        status={status}
        categories={categories}
        voice={voice}
        category={category}
        searchQuery={searchInput}
        authenticated={authenticated}
        onVoiceChange={handleVoiceChange}
        onCategoryToggle={handleCategoryToggle}
        onSearchChange={handleSearchChange}
      />

      {error ? (
        <div className="vc-tag-wall__empty vc-glass">
          <h3>无法连接到语音服务后端</h3>
          <p>{error}</p>
        </div>
      ) : loading ? (
        <div className="vc-tag-wall__empty vc-glass">
          <p>正在加载语音标签墙…</p>
        </div>
      ) : tags.length === 0 ? (
        <div className="vc-tag-wall__empty vc-glass">
          <h3>当前筛选下还没有语音标签</h3>
          <p>
            {authenticated
              ? "点击右上角「贴新标签」创建你的第一条语音便签吧。"
              : "你可以清空筛选条件，或使用管理员登录贴上新的文字标签。"}
          </p>
        </div>
      ) : (
        <section className="vc-tag-wall__grid">
          {tags.map((tag) => (
            <TagCard key={tag.id} tag={tag} />
          ))}
        </section>
      )}
    </>
  );
}
