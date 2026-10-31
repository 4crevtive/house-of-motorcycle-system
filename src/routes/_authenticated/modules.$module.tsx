import { createFileRoute, notFound } from "@tanstack/react-router";
import { Construction, Check } from "lucide-react";
import { PLANNED_MODULES } from "@/components/app/nav";
import { PageHeader } from "@/components/app/ui";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/modules/$module")({
  beforeLoad: ({ params }) => {
    if (!PLANNED_MODULES[params.module]) throw notFound();
  },
  head: () => ({ meta: [{ title: "قيد التطوير — العامرية موتو" }] }),
  component: PlannedModule,
});

function PlannedModule() {
  const { module } = Route.useParams();
  const m = PLANNED_MODULES[module];
  if (!m) return null;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={m.label} description={<Badge variant="lime">{m.phase} من خطة التنفيذ</Badge>} />
      <div className="panel speed-lines p-8">
        <Construction className="h-10 w-10 text-lime" />
        <h2 className="mt-4 text-lg font-bold">هذا القسم ضمن المراحل القادمة</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          القاعدة جاهزة: العملاء، المخزون بالشاسيه، الصلاحيات وسجل التدقيق. هذا القسم سيُبنى فوقها بنفس القواعد المعتمدة في الملف المرجعي.
        </p>
        <ul className="mt-5 space-y-2 text-sm">
          {m.scope.map((s) => (
            <li key={s} className="flex items-center gap-2"><Check className="h-4 w-4 text-lime" /> {s}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
