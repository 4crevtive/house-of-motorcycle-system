import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, CalendarDays, Trophy, Users, Wallet, Percent, Boxes, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, StatCard, StageBadge, FollowUpBadge, EmptyState } from "@/components/app/ui";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CUSTOMER_TYPES,
  LEAD_SOURCES,
  LEAD_STAGES,
  conversionRate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPercent,
} from "@/lib/domain";
import { usePermissions } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "لوحة التحكم — العامرية موتو" }] }),
  component: Dashboard,
});

type Dash = {
  total_leads: number;
  open_leads: number;
  won: number;
  lost: number;
  revenue: number;
  new_today: number;
  fu_overdue: number;
  fu_today: number;
  fu_upcoming: number;
  by_stage: Record<string, number>;
  by_source: Record<string, number>;
  by_customer_type: Record<string, number>;
  by_owner: { owner_user_id: string; full_name: string; leads: number; won: number; revenue: number; due_follow_ups: number }[];
  units_available: number;
  units_inspection: number;
};

function Dashboard() {
  const perms = usePermissions();
  const dash = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("crm_dashboard");
      if (error) throw error;
      return data as unknown as Dash;
    },
  });

  const due = useQuery({
    queryKey: ["follow-ups", "due-dashboard"],
    enabled: perms.isCrmUser,
    queryFn: async () => {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("follow_ups")
        .select("id, due_at, status, notes, lead_id, leads(stage, lead_number), customers(full_name)")
        .eq("status", "pending")
        .lte("due_at", end.toISOString())
        .order("due_at")
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const d = dash.data;
  const scopeText = perms.isManager ? "كل الفرص في المعرض" : "الفرص المسندة إليك";

  return (
    <div>
      <PageHeader title={`أهلًا ${perms.me?.fullName ?? ""}`} description={`ملخص اليوم — ${scopeText}`} />

      {!d ? (
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="إجمالي العملاء" value={formatNumber(d.total_leads)} icon={Users} hint={`${formatNumber(d.new_today)} جديد اليوم`} />
            <StatCard label="تم البيع" value={formatNumber(d.won)} icon={Trophy} tone="success" hint={`${formatNumber(d.open_leads)} فرصة مفتوحة`} />
            <StatCard label="إجمالي المبيعات" value={formatMoney(d.revenue)} icon={Wallet} tone="lime" />
            <StatCard label="نسبة التحويل" value={formatPercent(conversionRate(d.won, d.total_leads))} icon={Percent} />
            <StatCard label="متابعات متأخرة" value={formatNumber(d.fu_overdue)} icon={AlertTriangle} tone="destructive" />
            <StatCard label="متابعات اليوم" value={formatNumber(d.fu_today)} icon={CalendarDays} tone="warning" />
            <StatCard label="متابعات قادمة" value={formatNumber(d.fu_upcoming)} icon={CalendarClock} />
            <StatCard
              label="وحدات متاحة للبيع"
              value={formatNumber(d.units_available)}
              icon={Boxes}
              hint={`${formatNumber(d.units_inspection)} تحت الفحص`}
            />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <section className="panel p-5 xl:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-bold">المتابعات المطلوبة حتى نهاية اليوم</h2>
                <Link to="/follow-ups" className="text-sm text-lime hover:underline">كل المتابعات</Link>
              </div>
              {!perms.isCrmUser ? (
                <p className="text-sm text-muted-foreground">المتابعات متاحة لفريق المبيعات.</p>
              ) : due.data && due.data.length === 0 ? (
                <EmptyState icon={CalendarClock} title="لا توجد متابعات مطلوبة" text="كل المتابعات المستحقة تمت. 👌" />
              ) : (
                <ul className="divide-y">
                  {(due.data ?? []).map((f) => (
                    <li key={f.id}>
                      <Link to="/leads/$id" params={{ id: f.lead_id }} className="flex items-center gap-3 py-3 hover:bg-accent/30 -mx-2 px-2 rounded-md">
                        <FollowUpBadge dueAt={f.due_at} status={f.status} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{f.customers?.full_name}</div>
                          <div className="truncate text-xs text-muted-foreground">{f.notes || "متابعة"}</div>
                        </div>
                        {f.leads && <StageBadge stage={f.leads.stage} />}
                        <span className="text-xs text-muted-foreground">{formatDateTime(f.due_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel p-5">
              <h2 className="mb-4 font-bold">توزيع حالات العملاء</h2>
              <CountList
                total={d.total_leads}
                rows={LEAD_STAGES.map((s) => ({ key: s.value, label: <StageBadge stage={s.value} />, count: d.by_stage[s.value] ?? 0 }))}
              />
            </section>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <section className="panel overflow-x-auto p-5 xl:col-span-2">
              <h2 className="mb-4 font-bold">أداء المودريتورز والمبيعات</h2>
              {d.by_owner.length === 0 ? (
                <EmptyState icon={UserPlus} title="لا توجد بيانات بعد" text="سجّل أول عميل من زر «عميل جديد» بالأعلى." />
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground">
                    <tr className="border-b text-right">
                      <th className="py-2 font-medium">الموظف</th>
                      <th className="py-2 font-medium">العملاء</th>
                      <th className="py-2 font-medium">تم البيع</th>
                      <th className="py-2 font-medium">المبيعات</th>
                      <th className="py-2 font-medium">التحويل</th>
                      <th className="py-2 font-medium">متابعات مستحقة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.by_owner.map((o) => (
                      <tr key={o.owner_user_id} className="border-b last:border-0">
                        <td className="py-2.5 font-medium">{o.full_name || "—"}</td>
                        <td className="py-2.5 ltr-nums">{formatNumber(o.leads)}</td>
                        <td className="py-2.5 ltr-nums">{formatNumber(o.won)}</td>
                        <td className="py-2.5">{formatMoney(o.revenue)}</td>
                        <td className="py-2.5 font-semibold text-lime">{formatPercent(conversionRate(o.won, o.leads))}</td>
                        <td className="py-2.5 ltr-nums">{formatNumber(o.due_follow_ups)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="panel space-y-6 p-5">
              <div>
                <h2 className="mb-3 font-bold">مصادر التواصل</h2>
                <CountList
                  total={d.total_leads}
                  rows={Object.entries(d.by_source).map(([k, c]) => ({ key: k, label: LEAD_SOURCES[k] ?? k, count: c }))}
                />
              </div>
              <div>
                <h2 className="mb-3 font-bold">أنواع العملاء</h2>
                <CountList
                  total={d.total_leads}
                  rows={Object.entries(d.by_customer_type).map(([k, c]) => ({ key: k, label: CUSTOMER_TYPES[k] ?? k, count: c }))}
                />
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function CountList({ rows, total }: { rows: { key: string; label: React.ReactNode; count: number }[]; total: number }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">لا توجد بيانات.</p>;
  return (
    <ul className="space-y-2.5 text-sm">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center justify-between gap-3">
          <span>{r.label}</span>
          <span className="flex items-center gap-3">
            <span className="font-semibold ltr-nums">{formatNumber(r.count)}</span>
            <span className="w-10 text-left text-xs text-muted-foreground ltr-nums">{formatPercent(conversionRate(r.count, total))}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
