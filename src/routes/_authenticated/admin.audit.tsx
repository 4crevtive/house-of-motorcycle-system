import { createFileRoute } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { History } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, NativeSelect, PageHeader, TableShell } from "@/components/app/ui";
import { formatDateTime } from "@/lib/domain";
import { useStaffName } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => ({
    meta: brandPageMeta("سجل التدقيق", "سجل غير قابل للتعديل لكل العمليات الحساسة في النظام."),
  }),
  component: AuditPage,
});

const ENTITY: Record<string, string> = {
  customers: "عميل",
  leads: "فرصة",
  user_roles: "صلاحية",
  profiles: "مستخدم",
  vehicle_units: "مركبة",
  vehicle_unit_costs: "تكلفة مركبة",
  product_variants: "إصدار/سعر",
  suppliers: "مورد",
};
const ACTION: Record<
  string,
  { label: string; tone: "success" | "info" | "destructive" | "warning" }
> = {
  CREATE: { label: "إنشاء", tone: "success" },
  UPDATE: { label: "تعديل", tone: "info" },
  DELETE: { label: "حذف", tone: "destructive" },
  ASSIGN: { label: "تحويل", tone: "warning" },
};

function diff(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return [];
  return Object.keys(after)
    .filter(
      (k) =>
        !["updated_at", "created_at"].includes(k) &&
        JSON.stringify(before[k]) !== JSON.stringify(after[k]),
    )
    .map((k) => ({ k, from: before[k], to: after[k] }));
}

function AuditPage() {
  const staffName = useStaffName();
  const [entity, setEntity] = useState("");
  const q = useQuery({
    queryKey: ["audit", entity],
    queryFn: async () => {
      let query = supabase
        .from("audit_logs")
        .select("*")
        .order("occurred_at", { ascending: false })
        .limit(300);
      if (entity) query = query.eq("entity_type", entity);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  return (
    <div>
      <PageHeader
        title="سجل التدقيق"
        description="مين عمل إيه ومتى — مع القيم قبل وبعد"
        actions={
          <NativeSelect value={entity} onChange={(e) => setEntity(e.target.value)} className="w-48">
            <option value="">كل الأنواع</option>
            {Object.entries(ENTITY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        }
      />
      {q.isLoading ? (
        <Skeleton className="h-72" />
      ) : !q.data?.length ? (
        <EmptyState icon={History} title="لا توجد أحداث بعد" />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">الوقت</th>
                <th className="p-3 font-medium">المستخدم</th>
                <th className="p-3 font-medium">الإجراء</th>
                <th className="p-3 font-medium">العنصر</th>
                <th className="p-3 font-medium">التغييرات</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((a) => {
                const changes = diff(
                  a.before_data as Record<string, unknown> | null,
                  a.after_data as Record<string, unknown> | null,
                );
                const act = ACTION[a.action] ?? { label: a.action, tone: "info" as const };
                return (
                  <tr key={a.id} className="border-t align-top">
                    <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                      {formatDateTime(a.occurred_at)}
                    </td>
                    <td className="p-3">{a.actor_id ? staffName(a.actor_id) : "النظام"}</td>
                    <td className="p-3">
                      <Badge variant={act.tone}>{act.label}</Badge>
                    </td>
                    <td className="p-3">{ENTITY[a.entity_type] ?? a.entity_type}</td>
                    <td className="p-3 text-xs">
                      {a.reason && <div className="mb-1">السبب: {a.reason}</div>}
                      {changes.slice(0, 6).map((c) => (
                        <div key={c.k} className="font-mono" dir="ltr">
                          {c.k}:{" "}
                          <span className="text-muted-foreground">{String(c.from ?? "∅")}</span> →{" "}
                          <span className="text-lime">{String(c.to ?? "∅")}</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableShell>
      )}
    </div>
  );
}
