import { Suspense } from "react";
import { TagWall } from "@/components/wall/TagWall";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="vc-tag-wall__empty vc-glass">
          <p>正在加载语音标签墙…</p>
        </div>
      }
    >
      <TagWall />
    </Suspense>
  );
}
