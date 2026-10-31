import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { BarChart3, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, NativeSelect, PageHeader, StatCard } from "@/components/app/ui";
import { SimpleTable, downloadCsv } from "@/components/app/sales-ui";
import {
  CATEGORIES,
  PAYMENT_METHODS,
  UNIT_STATUSES,
  agingBucket,
  allocateSchedule,
  cairoToday,
  daysInStock,
  formatMoney,
  formatNumber,
  formatPercent,
  toCsv,
} from "@/lib/domain";
import { usePermissions, useStaffName } from "@/lib/session";
import { variantLabel } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "التقارير والتصدير — العامرية موتو" },
      { name: "description", content: "تقارير المبيعات والتحصيل والمخزون الراكد وأعمار الأقساط والأرباح مع تصدير CSV." },
    ],
  }),
  component: ReportsPage,
});

const PERIODS: Record<string, string> = { month: "هذا الشهر", last_month: "الشهر الماضي", year: "هذه السنة", all: "كل الفترات" };
function periodRange(p: string): [Date | null, Date | null] {
  const now = new Date();
  if (p === "month") return [new Date(now.getFullYear(), now.getMonth(), 1), null];
  if (p === "last_month") return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1)];
  if (p === "year") return [new Date(now.getFullYear(), 0, 1), null];
  return [null, null];
}
const inRange = (d: string | null, [a, b]: [Date | null, Date | null]) => {
  if (!d) return false;
  const t = new Date(d);
  return (!a || t >= a) && (!b || t < b);
};

function ReportsPage() {
  const perms = usePermissions();
  const staffName = useStaffName();
  const allowed = perms.isManager || perms.canFinance || perms.roles.includes("viewer");
  const [period, setPeriod] = useState("month");
  const range = periodRange(period);

  const invoices = useQuery({
    queryKey: ["reports", "invoices"],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select(
          "id, invoice_number, total, subtotal, discount_amount, approved_at, created_by, payment_type, status, customers(full_name), sales_invoice_lines(vehicle_unit_id, unit_price, vehicle_units(chassis_number, product_variants(variant_code, color, product_models(name, category, brands(name)))))",
        )
        .eq("status", "approved");
      if (error) throw error;
      return data;
    },
  });
  const units = useQuery({
    queryKey: ["reports", "stock"],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_units")
        .select("id, chassis_number, received_at, lifecycle_status, product_variants(variant_code, color, sale_price, product_models(name, category, brands(name)))")
        .in("lifecycle_status", ["in_inspection", "available", "reserved", "returned"])
        .order("received_at");
      if (error) throw error;
      return data;
    },
  });
  const payments = useQuery({
    queryKey: ["reports", "payments"],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase.from("payments").select("amount, method, kind, received_at, status").eq("status", "verified");
      if (error) throw error;
      return data;
    },
  });
  const contracts = useQuery({
    queryKey: ["reports", "installments"],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installment_contracts")
        .select("id, contract_number, base_paid, current_version, customers(full_name), installment_schedule(id, version, seq, due_date, amount), sales_invoices(payments(amount, status))");
      if (error) throw error;
      const today = cairoToday();
      return data.map((c) => {
        const paid = (c.sales_invoices?.payments ?? []).filter((p) => p.status !== "void").reduce((s, p) => s + Number(p.amount), 0);
        return { ...c, rows: allocateSchedule(c.installment_schedule.filter((s) => s.version === c.current_version), paid - Number(c.base_paid), today) };
      });
    },
  });
  const costs = useQuery({
    queryKey: ["reports", "costs"],
    enabled: allowed && perms.canSeeCost,
    queryFn: async () => {
      const { data, error } = await supabase.from("vehicle_unit_costs").select("vehicle_unit_id, purchase_cost, landed_cost");
      if (error) throw error;
      return new Map(data.map((c) => [c.vehicle_unit_id, Number(c.purchase_cost) + Number(c.landed_cost)]));
    },
  });

  const sold = useMemo(() => (invoices.data ?? []).filter((i) => inRange(i.approved_at, range)), [invoices.data, period]);
  const lines = sold.flatMap((i) => i.sales_invoice_lines.map((l) => ({ ...l, invoice: i })));

  const byModel = groupSum(lines, (l) => variantLabel(l.vehicle_units?.product_variants), (l) => Number(l.unit_price));
  const byEmployee = groupSum(sold, (i) => staffName(i.created_by), (i) => Number(i.total), (i) => Number(i.discount_amount));
  const byCategory = groupSum(lines, (l) => CATEGORIES[l.vehicle_units?.product_variants?.product_models?.category ?? ""] ?? "—", (l) => Number(l.unit_price));
  const byMethod = groupSum((payments.data ?? []).filter((p) => inRange(p.received_at, range)), (p) => PAYMENT_METHODS[p.method] ?? p.method, (p) => Number(p.amount));

  const stock = (units.data ?? []).map((u) => ({ ...u, days: daysInStock(u.received_at) }));
  const stockBuckets = [
    { label: "أقل من 30 يوم", f: (d: number) => d < 30 },
    { label: "30 – 60 يوم", f: (d: number) => d >= 30 && d < 60 },
    { label: "60 – 90 يوم", f: (d: number) => d >= 60 && d < 90 },
    { label: "أكثر من 90 يوم (راكد)", f: (d: number) => d >= 90 },
  ].map((b) => ({ label: b.label, count: stock.filter((s) => b.f(s.days)).length, value: stock.filter((s) => b.f(s.days)).reduce((a, s) => a + Number(s.product_variants?.sale_price ?? 0), 0) }));

  const overdueRows = (contracts.data ?? []).flatMap((c) => c.rows.filter((r) => r.state === "overdue").map((r) => ({ c, r })));
  const instBuckets = ["1-30", "31-60", "61-90", "90+"].map((b) => {
    const rows = overdueRows.filter((o) => agingBucket(o.r.daysLate) === b);
    return { b, count: rows.length, amount: rows.reduce((s, o) => s + o.r.remaining, 0) };
  });
  const notDue = (contracts.data ?? []).flatMap((c) => c.rows.filter((r) => r.state !== "overdue")).reduce((s, r) => s + r.remaining, 0);

  const profitLines = perms.canSeeCost
    ? lines.map((l) => {
        const cost = costs.data?.get(l.vehicle_unit_id);
        return { ...l, cost, profit: cost === undefined ? null : Number(l.unit_price) - cost };
      })
    : [];
  const profitTotal = profitLines.reduce((s, l) => s + (l.profit ?? 0), 0);

  if (!allowed) return <EmptyState icon={BarChart3} title="التقارير للإدارة والحسابات فقط" />;
  const loading = invoices.isLoading || units.isLoading;
  const revenue = sold.reduce((s, i) => s + Number(i.total), 0);
  const discounts = sold.reduce((s, i) => s + Number(i.discount_amount), 0);

  return (
    <div>
      <PageHeader
        title="التقارير والتصدير"
        description="أرقام وجداول فقط، وكل جدول يمكن تصديره CSV يفتح في Excel."
        actions={
          <NativeSelect value={period} onChange={(e) => setPeriod(e.target.value)} className="w-40">
            {Object.entries(PERIODS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </NativeSelect>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="مبيعات معتمدة" value={formatMoney(revenue)} tone="lime" hint={`${formatNumber(sold.length)} فاتورة — ${formatNumber(lines.length)} وحدة`} />
        <StatCard label="إجمالي الخصومات" value={formatMoney(discounts)} tone="warning" hint={revenue + discounts > 0 ? `${formatPercent(discounts / (revenue + discounts))} من سعر القائمة` : undefined} />
        <StatCard label="المحصل (مراجَع)" value={formatMoney(byMethod.reduce((s, r) => s + r.sum, 0))} tone="success" />
        {perms.canSeeCost ? (
          <StatCard label="مجمل الربح" value={formatMoney(profitTotal)} tone={profitTotal >= 0 ? "success" : "destructive"} />
        ) : (
          <StatCard label="مخزون متاح" value={formatNumber(stock.filter((s) => s.lifecycle_status === "available").length)} />
        )}
      </div>

      {loading ? (
        <Skeleton className="h-72" />
      ) : (
        <Tabs defaultValue="sales" dir="rtl">
          <TabsList className="flex-wrap">
            <TabsTrigger value="sales">المبيعات</TabsTrigger>
            <TabsTrigger value="employees">الموظفين</TabsTrigger>
            <TabsTrigger value="collections">التحصيل</TabsTrigger>
            <TabsTrigger value="stock">المخزون الراكد</TabsTrigger>
            <TabsTrigger value="installments">أعمار الأقساط</TabsTrigger>
            {perms.canSeeCost && <TabsTrigger value="profit">الأرباح</TabsTrigger>}
          </TabsList>

          <TabsContent value="sales" className="mt-4 space-y-6">
            <Section title="حسب الموديل" csv={() => toCsv(["الموديل", "الوحدات", "المبيعات"], byModel.map((r) => [r.key, r.count, r.sum]))} name="sales-by-model">
              <SimpleTable headers={["الموديل", "الوحدات", "المبيعات"]}>
                {byModel.map((r) => (
                  <tr key={r.key} className="border-t"><td className="p-3">{r.key}</td><td className="p-3">{formatNumber(r.count)}</td><td className="p-3 font-medium">{formatMoney(r.sum)}</td></tr>
                ))}
              </SimpleTable>
            </Section>
            <Section title="حسب الفئة" csv={() => toCsv(["الفئة", "الوحدات", "المبيعات"], byCategory.map((r) => [r.key, r.count, r.sum]))} name="sales-by-category">
              <SimpleTable headers={["الفئة", "الوحدات", "المبيعات"]}>
                {byCategory.map((r) => (
                  <tr key={r.key} className="border-t"><td className="p-3">{r.key}</td><td className="p-3">{formatNumber(r.count)}</td><td className="p-3 font-medium">{formatMoney(r.sum)}</td></tr>
                ))}
              </SimpleTable>
            </Section>
            <Section
              title="الفواتير"
              name="invoices"
              csv={() => toCsv(["الفاتورة", "العميل", "النوع", "الإجمالي", "الخصم", "تاريخ الاعتماد"], sold.map((i) => [i.invoice_number, i.customers?.full_name, i.payment_type, i.total, i.discount_amount, i.approved_at]))}
            >
              <SimpleTable headers={["الفاتورة", "العميل", "النوع", "الإجمالي", "الخصم"]}>
                {sold.map((i) => (
                  <tr key={i.id} className="border-t">
                    <td className="p-3 font-mono text-xs" dir="ltr">{i.invoice_number}</td>
                    <td className="p-3">{i.customers?.full_name}</td>
                    <td className="p-3">{i.payment_type === "cash" ? "كاش" : "تقسيط"}</td>
                    <td className="p-3">{formatMoney(i.total)}</td>
                    <td className="p-3">{formatMoney(i.discount_amount)}</td>
                  </tr>
                ))}
              </SimpleTable>
            </Section>
          </TabsContent>

          <TabsContent value="employees" className="mt-4">
            <Section title="مبيعات كل موظف" name="sales-by-employee" csv={() => toCsv(["الموظف", "الفواتير", "المبيعات", "الخصومات"], byEmployee.map((r) => [r.key, r.count, r.sum, r.extra]))}>
              <SimpleTable headers={["الموظف", "الفواتير", "المبيعات", "الخصومات الممنوحة"]}>
                {byEmployee.map((r) => (
                  <tr key={r.key} className="border-t"><td className="p-3">{r.key}</td><td className="p-3">{formatNumber(r.count)}</td><td className="p-3 font-medium">{formatMoney(r.sum)}</td><td className="p-3">{formatMoney(r.extra)}</td></tr>
                ))}
              </SimpleTable>
            </Section>
          </TabsContent>

          <TabsContent value="collections" className="mt-4">
            <Section title="التحصيل المراجَع حسب طريقة الدفع" name="collections" csv={() => toCsv(["الطريقة", "عدد الإيصالات", "المبلغ"], byMethod.map((r) => [r.key, r.count, r.sum]))}>
              <SimpleTable headers={["طريقة الدفع", "عدد الإيصالات", "المبلغ"]}>
                {byMethod.map((r) => (
                  <tr key={r.key} className="border-t"><td className="p-3">{r.key}</td><td className="p-3">{formatNumber(r.count)}</td><td className="p-3 font-medium">{formatMoney(r.sum)}</td></tr>
                ))}
              </SimpleTable>
            </Section>
          </TabsContent>

          <TabsContent value="stock" className="mt-4 space-y-6">
            <div className="grid gap-3 sm:grid-cols-4">
              {stockBuckets.map((b) => (
                <div key={b.label} className="panel p-4">
                  <div className="text-xs text-muted-foreground">{b.label}</div>
                  <div className="mt-1 font-display text-xl font-bold">{formatNumber(b.count)} وحدة</div>
                  <div className="text-[11px] text-muted-foreground">بسعر البيع {formatMoney(b.value)}</div>
                </div>
              ))}
            </div>
            <Section
              title="الوحدات في المخزن (الأقدم أولًا)"
              name="stock-aging"
              csv={() => toCsv(["الشاسيه", "الموديل", "الحالة", "أيام في المخزن", "سعر البيع"], stock.map((s) => [s.chassis_number, variantLabel(s.product_variants), UNIT_STATUSES[s.lifecycle_status]?.label, s.days, s.product_variants?.sale_price]))}
            >
              <SimpleTable headers={["الشاسيه", "الموديل", "الحالة", "أيام في المخزن", "سعر البيع"]}>
                {stock.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="p-3 font-mono text-xs" dir="ltr">{s.chassis_number}</td>
                    <td className="p-3">{variantLabel(s.product_variants)}</td>
                    <td className="p-3">{UNIT_STATUSES[s.lifecycle_status]?.label}</td>
                    <td className={s.days >= 90 ? "p-3 font-medium text-destructive" : "p-3"}>{formatNumber(s.days)}</td>
                    <td className="p-3">{formatMoney(s.product_variants?.sale_price)}</td>
                  </tr>
                ))}
              </SimpleTable>
            </Section>
          </TabsContent>

          <TabsContent value="installments" className="mt-4">
            <Section
              title="أعمار المتأخرات (Aging)"
              name="installments-aging"
              csv={() => toCsv(["الفئة", "عدد الأقساط", "المبلغ"], [["غير مستحق بعد", "", notDue], ...instBuckets.map((b) => [`${b.b} يوم`, b.count, b.amount])])}
            >
              <SimpleTable headers={["الفئة", "عدد الأقساط", "المبلغ"]}>
                <tr className="border-t"><td className="p-3">غير مستحق بعد</td><td className="p-3">—</td><td className="p-3">{formatMoney(notDue)}</td></tr>
                {instBuckets.map((b) => (
                  <tr key={b.b} className="border-t"><td className="p-3">متأخر {b.b} يوم</td><td className="p-3">{formatNumber(b.count)}</td><td className="p-3 font-medium text-destructive">{formatMoney(b.amount)}</td></tr>
                ))}
              </SimpleTable>
            </Section>
          </TabsContent>

          {perms.canSeeCost && (
            <TabsContent value="profit" className="mt-4">
              <Section
                title="ربح كل وحدة مباعة (سعر البيع − التكلفة)"
                name="profit"
                csv={() => toCsv(["الفاتورة", "الشاسيه", "الموديل", "سعر البيع", "التكلفة", "الربح"], profitLines.map((l) => [l.invoice.invoice_number, l.vehicle_units?.chassis_number, variantLabel(l.vehicle_units?.product_variants), l.unit_price, l.cost ?? "", l.profit ?? ""]))}
              >
                <SimpleTable headers={["الفاتورة", "الشاسيه", "الموديل", "سعر البيع", "التكلفة", "الربح"]}>
                  {profitLines.map((l) => (
                    <tr key={l.invoice.id + l.vehicle_unit_id} className="border-t">
                      <td className="p-3 font-mono text-xs" dir="ltr">{l.invoice.invoice_number}</td>
                      <td className="p-3 font-mono text-xs" dir="ltr">{l.vehicle_units?.chassis_number}</td>
                      <td className="p-3">{variantLabel(l.vehicle_units?.product_variants)}</td>
                      <td className="p-3">{formatMoney(l.unit_price)}</td>
                      <td className="p-3">{l.cost === undefined ? "غير مسجلة" : formatMoney(l.cost)}</td>
                      <td className={(l.profit ?? 0) < 0 ? "p-3 font-medium text-destructive" : "p-3 font-medium text-success"}>{l.profit === null ? "—" : formatMoney(l.profit)}</td>
                    </tr>
                  ))}
                </SimpleTable>
              </Section>
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}

function groupSum<T>(items: T[], key: (t: T) => string, value: (t: T) => number, extra?: (t: T) => number) {
  const m = new Map<string, { key: string; count: number; sum: number; extra: number }>();
  for (const it of items) {
    const k = key(it);
    const r = m.get(k) ?? { key: k, count: 0, sum: 0, extra: 0 };
    r.count += 1;
    r.sum += value(it);
    r.extra += extra ? extra(it) : 0;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.sum - a.sum);
}

function Section({ title, children, csv, name }: { title: string; children: ReactNode; csv: () => string; name: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <Button size="sm" variant="outline" onClick={() => downloadCsv(`${name}-${cairoToday()}.csv`, csv())}>
          <Download /> CSV
        </Button>
      </div>
      {children}
    </div>
  );
}
