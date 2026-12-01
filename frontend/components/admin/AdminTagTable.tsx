"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { statusLabel } from "@/lib/format";
import type { VoiceTag } from "@/types";

export interface AdminTagTableProps {
  tags: VoiceTag[];
  authenticated: boolean;
  onPlay: (tag: VoiceTag) => void;
  onResynthesize: (tagId: number) => void;
  onRequestDelete: (tag: VoiceTag) => void;
}

export function AdminTagTable({
  tags,
  authenticated,
  onPlay,
  onResynthesize,
  onRequestDelete,
}: AdminTagTableProps) {
  return (
    <section className="vc-glass vc-admin-table-wrap">
      <table className="vc-admin-table">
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
                  className="vc-admin-table__title-link"
                >
                  {tag.title}
                </Link>
              </td>
              <td>
                <Badge type="accent" accent={tag.accent}>
                  {tag.preset_short}
                </Badge>
              </td>
              <td>
                <Badge type={tag.status}>{statusLabel(tag.status)}</Badge>
              </td>
              <td>
                {tag.audio_duration ? `${tag.audio_duration.toFixed(1)}s` : "-"}{" "}
                / {tag.synth_seconds ? `${tag.synth_seconds.toFixed(1)}s` : "缓存"}
              </td>
              <td>
                <div className="vc-admin-table__row-actions">
                  {tag.status === "ready" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onPlay(tag)}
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
                        onClick={() => onResynthesize(tag.id)}
                      >
                        重合成
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        danger
                        onClick={() => onRequestDelete(tag)}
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
  );
}
