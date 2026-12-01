import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, FollowUpBadge, PageHeader, StageBadge, TableShell } from "@/components/app/ui";
import { followUpState, formatDateTime, type FollowUpState } from "@/lib/domain";
import { useStaffName } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/follow-ups")({
  head: () => ({
    meta: brandPageMeta("المتابعات", "المتابعات المستحقة والمتأخرة والقادمة لفريق المبيعات."),
  }),
  component: FollowUpsPage,
});

const TABS: { key: FollowUpState | "all"; label: string }[] = [
  { key: "overdue", label: "متأخرة" },
  { key: "today", label: "اليوم" },
  { key: "upcoming", label: "قادمة" },
  { key: "all", label: "الكل" },
];

function FollowUpsPage() {
  const staffName = useStaffName();
  const [tab, setTab] = useState<FollowUpState | "all">("overdue");
  const q = useQuery({
    queryKey: ["follow-ups", "pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("follow_ups")
        .select(
          "id, due_at, status, notes, assigned_to, lead_id, leads(stage, lead_number), customers(full_name, customer_contacts(contact_value))",
        )
        .eq("status", "pending")
        .order("due_at")
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });

  const counts = useMemo(() => {
    const c = { overdue: 0, today: 0, upcoming: 0, all: 0 };
    for (const f of q.data ?? []) {
      const s = followUpState(f.due_at, f.status);
      if (s) c[s]++;
      c.all++;
    }
    return c;
  }, [q.data]);

  const rows = (q.data ?? []).filter(
    (f) => tab === "all" || followUpState(f.due_at, f.status) === tab,
  );

  return (
    <div>
      <PageHeader title="المتابعات" description="المتابعات المفتوحة مرتبة بالموعد" />
      <div className="filter-bar mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button
            key={t.key}
            size="sm"
            variant={tab === t.key ? "default" : "secondary"}
            onClick={() => setTab(t.key)}
          >
            {t.label} <span className="ltr-nums opacity-70">({counts[t.key]})</span>
          </Button>
        ))}
      </div>
      {q.isLoading ? (
        <Skeleton className="h-72" />
      ) : rows.length === 0 ? (
        <EmptyState icon={CalendarClock} title="لا توجد متابعات هنا" />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">التنبيه</th>
                <th className="p-3 font-medium">العميل</th>
                <th className="p-3 font-medium">الهاتف</th>
                <th className="p-3 font-medium">المرحلة</th>
                <th className="p-3 font-medium">الموعد</th>
                <th className="p-3 font-medium">المسؤول</th>
                <th className="p-3 font-medium">الغرض</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.id} className="border-t">
                  <td className="p-3">
                    <FollowUpBadge dueAt={f.due_at} status={f.status} />
                  </td>
                  <td className="p-3 font-medium">
                    <Link to="/leads/$id" params={{ id: f.lead_id }} className="hover:text-lime">
                      {f.customers?.full_name}
                    </Link>
                  </td>
                  <td className="p-3 ltr-nums">
                    {f.customers?.customer_contacts?.[0]?.contact_value}
                  </td>
                  <td className="p-3">{f.leads && <StageBadge stage={f.leads.stage} />}</td>
                  <td className="p-3 text-xs">{formatDateTime(f.due_at)}</td>
                  <td className="p-3">{staffName(f.assigned_to)}</td>
                  <td className="p-3 text-muted-foreground">{f.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}
    </div>
  );
}
