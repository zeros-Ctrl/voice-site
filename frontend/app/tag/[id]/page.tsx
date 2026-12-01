import { DetailPanel } from "@/components/detail/DetailPanel";
import { Button } from "@/components/ui/Button";

export default async function TagDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tagId = Number(id);

  if (!Number.isInteger(tagId) || tagId <= 0) {
    return (
      <section className="vc-stage-card vc-glass">
        <h2>无效的语音标签编号</h2>
        <p className="vc-muted">请求路径中的标签 ID 格式不正确。</p>
        <Button variant="primary" href="/wall">
          返回标签墙
        </Button>
      </section>
    );
  }

  return <DetailPanel tagId={tagId} />;
}
