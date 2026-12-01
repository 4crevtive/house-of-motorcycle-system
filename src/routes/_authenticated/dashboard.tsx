import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  CalendarClock,
  CalendarDays,
  PackagePlus,
  Receipt,
  ScanLine,
  Settings2,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { FollowUpBadge, StageBadge, EmptyState } from "@/components/app/ui";
import {
  INVOICE_STATUSES,
  LEAD_STAGES,
  conversionRate,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPercent,
} from "@/lib/domain";
import { usePermissions } from "@/lib/session";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: brandPageMeta("لوحة التحكم", "ملخص اليوم للعملاء والمبيعات والمتابعات والوحدات المتاحة."),
  }),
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
  by_owner: {
    owner_user_id: string;
    full_name: string;
    leads: number;
    won: number;
    revenue: number;
    due_follow_ups: number;
  }[];
  units_available: number;
  units_inspection: number;
};

type InvoiceLite = {
  id: string;
  invoice_number: string;
  total: number;
  status: string;
  created_at: string;
  approved_at: string | null;
  customers: { full_name: string } | null;
};

type MonthBucket = { label: string; total: number; current: boolean };

const compactMoney = (v: number) =>
  v >= 1_000_000
    ? `${(v / 1_000_000).toFixed(1)}M`
    : v >= 1000
      ? `${Math.round(v / 1000)}K`
      : `${Math.round(v)}`;

const todayLabel = new Intl.DateTimeFormat("ar-EG", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(new Date());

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
        .select(
          "id, due_at, status, notes, lead_id, leads(stage, lead_number), customers(full_name)",
        )
        .eq("status", "pending")
        .lte("due_at", end.toISOString())
        .order("due_at")
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const invoices = useQuery({
    queryKey: ["dashboard", "invoices"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select("id, invoice_number, total, status, created_at, approved_at, customers(full_name)")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data as unknown as InvoiceLite[];
    },
  });

  const monthly = useMemo<MonthBucket[]>(() => {
    const fmt = new Intl.DateTimeFormat("ar-EG", { month: "short" });
    const now = new Date();
    const buckets = Array.from({ length: 6 }, (_, i) => {
      const start = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return { start, label: fmt.format(start), total: 0, current: i === 5 };
    });
    for (const inv of invoices.data ?? []) {
      if (inv.status !== "approved" || !inv.approved_at) continue;
      const t = new Date(inv.approved_at);
      const bucket = buckets.find((b) => {
        const next = new Date(b.start.getFullYear(), b.start.getMonth() + 1, 1);
        return t >= b.start && t < next;
      });
      if (bucket) bucket.total += Number(inv.total);
    }
    return buckets.map(({ label, total, current }) => ({ label, total, current }));
  }, [invoices.data]);

  const recent = (invoices.data ?? []).slice(0, 5);

  const d = dash.data;
  const scopeText = perms.isManager ? "كل الفرص في المعرض" : "الفرص المسندة إليك";

  return (
    <div className="relative">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-brand opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand" />
            </span>
            {todayLabel}
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            لوحة التحكم
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            أهلًا {perms.me?.fullName ?? ""} — ملخص اليوم · {scopeText}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/reports">
            <TrendingUp /> التقرير الشهري
          </Link>
        </Button>
      </header>

      {!d ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-[1.25rem]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid animate-fade-up gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="إجمالي المبيعات"
              value={formatMoney(d.revenue)}
              hint={`${formatPercent(conversionRate(d.won, d.total_leads))} نسبة تحويل`}
              icon={Wallet}
              accent
            />
            <KpiCard
              label="إجمالي الطلبات"
              value={formatNumber(d.won)}
              hint={`${formatNumber(d.open_leads)} طلب مفتوح`}
              icon={Receipt}
            />
            <KpiCard
              label="إجمالي العملاء"
              value={formatNumber(d.total_leads)}
              hint={`+${formatNumber(d.new_today)} جديد اليوم`}
              icon={Users}
            />
            <KpiCard
              label="إجمالي المنتجات"
              value={formatNumber(d.units_available)}
              hint={`${formatNumber(d.units_inspection)} تحت الفحص`}
              icon={Boxes}
            />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-12">
            <MonthlySales months={monthly} loading={invoices.isLoading} />

            <section className="web3-panel p-5 xl:order-2 xl:col-span-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold">أحدث الطلبات</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">آخر الفواتير المسجّلة</p>
                </div>
                <Link
                  to="/sales"
                  className="shrink-0 rounded text-[11px] font-medium text-brand-light transition-colors hover:text-foreground"
                >
                  عرض الكل
                </Link>
              </div>

              {invoices.isLoading ? (
                <div className="mt-4 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-11 rounded-lg" />
                  ))}
                </div>
              ) : recent.length === 0 ? (
                <div className="mt-6 flex flex-col items-center justify-center py-6 text-center">
                  <Receipt className="h-8 w-8 text-muted-foreground/60" />
                  <p className="mt-2 text-sm text-muted-foreground">لا توجد فواتير بعد.</p>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-white/[0.05]">
                  {recent.map((inv) => (
                    <li key={inv.id}>
                      <Link
                        to="/sales"
                        className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-white/[0.03]"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand/25 bg-brand/10 text-[11px] font-bold text-brand-light">
                          {(inv.customers?.full_name ?? "?").trim().charAt(0)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">
                            {inv.customers?.full_name ?? "عميل نقدي"}
                          </div>
                          <div className="text-[10px] text-muted-foreground ltr-nums" dir="ltr">
                            {inv.invoice_number}
                          </div>
                        </div>
                        <div className="shrink-0 text-left">
                          <div className="text-sm font-semibold ltr-nums">
                            {formatMoney(inv.total)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {formatDate(inv.created_at)}
                          </div>
                        </div>
                        <Badge
                          variant={INVOICE_STATUSES[inv.status]?.tone ?? "muted"}
                          className="hidden shrink-0 sm:inline-flex"
                        >
                          {INVOICE_STATUSES[inv.status]?.label ?? inv.status}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="web3-panel p-5 xl:order-1 xl:col-span-3">
              <h2 className="font-bold">إجراءات سريعة</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">اختصارات لأكثر المهام استخدامًا</p>
              <div className="mt-4 space-y-2">
                {(perms.canManageInventory || perms.canSeeCost) && (
                  <QuickAction to="/scan" label="مسح مركبة (Scan)" icon={ScanLine} />
                )}
                <QuickAction to="/catalog" label="إضافة منتج" icon={PackagePlus} />
                <QuickAction to="/sales" label="عرض الطلبات" icon={Receipt} />
                {perms.isCrmUser && (
                  <QuickAction to="/follow-ups" label="متابعات اليوم" icon={CalendarClock} />
                )}
                {perms.canSeeAudit && (
                  <QuickAction to="/admin/settings" label="إعدادات النظام" icon={Settings2} />
                )}
              </div>
            </section>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <StatusCard
              icon={AlertTriangle}
              label="متابعات متأخرة"
              value={formatNumber(d.fu_overdue)}
              hint="تحتاج تدخل فوري"
              tone="danger"
              className="sm:order-3"
            />
            <StatusCard
              icon={Timer}
              label="وحدات تحت الفحص"
              value={formatNumber(d.units_inspection)}
              hint="قيد الفحص الفني"
              tone="warning"
              className="sm:order-2"
            />
            <StatusCard
              icon={ShieldCheck}
              label="حالة النظام"
              value={
                <span className="inline-flex items-center gap-2 text-success">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-75 motion-safe:animate-ping" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                  </span>
                  Online
                </span>
              }
              hint="كل الأنظمة تعمل بشكل جيد"
              tone="success"
              className="sm:order-1"
            />
          </div>

          {perms.isCrmUser && (
            <div className="mt-5 grid gap-5 xl:grid-cols-3">
              <section className="web3-panel p-5 xl:col-span-2">
                <div className="mb-1 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold">المتابعات المطلوبة حتى نهاية اليوم</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatNumber(d.fu_today)} متابعة اليوم · {formatNumber(d.fu_overdue)} متأخرة
                    </p>
                  </div>
                  <Link
                    to="/follow-ups"
                    className="shrink-0 text-[11px] font-medium text-brand-light hover:underline"
                  >
                    كل المتابعات
                  </Link>
                </div>
                {due.data && due.data.length === 0 ? (
                  <EmptyState
                    icon={CalendarClock}
                    title="لا توجد متابعات مطلوبة"
                    text="كل المتابعات المستحقة تمت. 👌"
                  />
                ) : (
                  <ul className="mt-2 divide-y divide-white/[0.05]">
                    {(due.data ?? []).map((f) => (
                      <li key={f.id}>
                        <Link
                          to="/leads/$id"
                          params={{ id: f.lead_id }}
                          className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-white/[0.03]"
                        >
                          <FollowUpBadge dueAt={f.due_at} status={f.status} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{f.customers?.full_name}</div>
                            <div className="truncate text-xs text-muted-foreground">
                              {f.notes || "متابعة"}
                            </div>
                          </div>
                          {f.leads && <StageBadge stage={f.leads.stage} />}
                          <span className="hidden text-xs text-muted-foreground sm:inline">
                            {formatDateTime(f.due_at)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="web3-panel p-5">
                <h2 className="mb-4 font-bold">توزيع حالات العملاء</h2>
                <CountList
                  total={d.total_leads}
                  rows={LEAD_STAGES.map((s) => ({
                    key: s.value,
                    label: <StageBadge stage={s.value} />,
                    count: d.by_stage[s.value] ?? 0,
                  }))}
                />
              </section>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-4 py-3">
            <span className="text-[10px] tracking-[0.22em] text-muted-foreground/50" dir="ltr">
              RIDE. DIFFERENT.
            </span>
            <span className="text-[11px] text-muted-foreground">معًا نصل لأبعد مدى</span>
            <span className="text-[10px] tracking-[0.22em] text-muted-foreground/50" dir="ltr">
              {BRAND.wordmarkFirst}{" "}
              <span className="text-brand-light/70">{BRAND.wordmarkAccent}</span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  accent?: boolean;
}) {
  return (
    <div className="web3-panel web3-panel-hover overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className="kpi-tile h-10 w-10 shrink-0">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div
        className={cn(
          "mt-4 text-right font-display text-2xl font-bold tracking-tight ltr-nums sm:text-[1.7rem]",
          accent && "text-brand-light",
        )}
      >
        {value}
      </div>
      {hint && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-1 w-1 rounded-full bg-brand/70" />
          {hint}
        </div>
      )}
    </div>
  );
}

function MonthlySales({ months, loading }: { months: MonthBucket[]; loading: boolean }) {
  const max = Math.max(1, ...months.map((m) => m.total));
  const total = months.reduce((s, m) => s + m.total, 0);

  return (
    <section className="web3-panel p-5 xl:order-3 xl:col-span-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">المبيعات الشهرية</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">آخر 6 أشهر · {formatMoney(total)}</p>
        </div>
        <span className="rounded-full border border-brand/25 bg-brand/10 px-2.5 py-1 text-[10px] font-medium text-brand-light">
          6M
        </span>
      </div>

      {loading ? (
        <Skeleton className="mt-5 h-44 rounded-xl" />
      ) : (
        <div className="relative mt-6 h-44">
          <div className="chart-grid pointer-events-none absolute inset-0" />
          <div className="relative flex h-full items-end gap-2 sm:gap-3">
            {months.map((m) => {
              const pct = m.total > 0 ? Math.max(8, Math.round((m.total / max) * 100)) : 3;
              return (
                <div key={m.label} className="group flex h-full flex-1 flex-col items-center gap-2">
                  <div className="relative w-full flex-1">
                    <span
                      className={cn(
                        "absolute inset-x-0 top-0 text-center text-[10px] font-medium transition-opacity ltr-nums",
                        m.total > 0 ? "text-brand-light/80" : "text-transparent",
                      )}
                    >
                      {compactMoney(m.total)}
                    </span>
                    <div
                      className={cn(
                        "chart-bar absolute inset-x-0 bottom-0 rounded-t-lg",
                        m.total === 0 && "opacity-20",
                        m.current && "ring-1 ring-brand-light/40",
                      )}
                      style={{ height: `${pct}%` }}
                      title={`${m.label}: ${formatMoney(m.total)}`}
                    />
                  </div>
                  <span
                    className={cn(
                      "text-[11px]",
                      m.current ? "font-semibold text-brand-light" : "text-muted-foreground",
                    )}
                  >
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

type QuickTo = "/catalog" | "/sales" | "/follow-ups" | "/admin/settings" | "/scan";

function QuickAction({ to, label, icon: Icon }: { to: QuickTo; label: string; icon: LucideIcon }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 transition-all hover:border-brand/40 hover:bg-brand/10"
    >
      <span className="kpi-tile h-8 w-8 shrink-0">
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 text-sm font-medium">{label}</span>
      <ArrowLeft className="h-4 w-4 text-muted-foreground transition-all group-hover:-translate-x-0.5 group-hover:text-brand-light" />
    </Link>
  );
}

function StatusCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  hint: string;
  tone: "danger" | "warning" | "success";
  className?: string;
}) {
  const tile =
    tone === "danger"
      ? "border-destructive/30 bg-destructive/15 text-destructive"
      : tone === "success"
        ? "border-success/30 bg-success/15 text-success"
        : "border-brand/30 bg-brand/15 text-brand-light";

  return (
    <div className={cn("web3-panel web3-panel-hover flex items-center gap-3 p-4", className)}>
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
          tile,
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] text-muted-foreground">{label}</div>
        <div className="font-display text-lg font-bold ltr-nums">{value}</div>
        <div className="truncate text-[11px] text-muted-foreground">{hint}</div>
      </div>
    </div>
  );
}

function CountList({
  rows,
  total,
}: {
  rows: { key: string; label: React.ReactNode; count: number }[];
  total: number;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">لا توجد بيانات.</p>;
  return (
    <ul className="space-y-2.5 text-sm">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center justify-between gap-3">
          <span>{r.label}</span>
          <span className="flex items-center gap-3">
            <span className="font-semibold ltr-nums">{formatNumber(r.count)}</span>
            <span className="w-10 text-left text-xs text-muted-foreground ltr-nums">
              {formatPercent(conversionRate(r.count, total))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
