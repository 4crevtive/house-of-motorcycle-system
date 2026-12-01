import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  AlertTriangle,
  CalendarClock,
  CalendarSync,
  CreditCard,
  FilePlus2,
  Loader2,
  Wallet,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, FormField, PageHeader, StatCard } from "@/components/app/ui";
import { PaymentDialog, PaymentsTable, Row, SimpleTable } from "@/components/app/sales-ui";
import {
  SCHEDULE_STATES,
  agingBucket,
  allocateSchedule,
  cairoToday,
  formatDate,
  formatMoney,
  formatNumber,
  installmentPlan,
  invoiceBalance,
  settingsFromRows,
  type AllocatedRow,
} from "@/lib/domain";
import { errorMessage, usePermissions } from "@/lib/session";
import { useFinanceChargeSupport, useSettings } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/installments")({
  validateSearch: z.object({
    id: z.string().optional(),
    invoice: z.string().optional(),
    customer: z.string().optional(),
  }),
  head: () => ({
    meta: brandPageMeta(
      "التقسيط والتحصيل",
      "عقود التقسيط المباشر وجداول الأقساط والمتأخرات وإعادة الجدولة.",
    ),
  }),
  component: InstallmentsPage,
});

const PAY_SELECT =
  "id, receipt_number, amount, method, reference, status, received_at, received_by, void_reason";

function useContracts() {
  return useQuery({
    queryKey: ["installments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("installment_contracts")
        .select(
          `*, customers(id, full_name, customer_code, customer_contacts(contact_value, is_primary)),
           installment_schedule(id, version, seq, due_date, amount, reason, created_at),
           sales_invoices(id, invoice_number, total, deposit_applied, payments(${PAY_SELECT}))`,
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      const today = cairoToday();
      return data.map((c) => {
        const inv = c.sales_invoices;
        const payments = inv?.payments ?? [];
        const paidTotal = payments
          .filter((p) => p.status !== "void")
          .reduce((s, p) => s + Number(p.amount), 0);
        const current = c.installment_schedule.filter((s) => s.version === c.current_version);
        const rows = allocateSchedule(current, paidTotal - Number(c.base_paid), today);
        const balance = inv ? invoiceBalance(inv.total, inv.deposit_applied, payments) : 0;
        return { ...c, rows, balance, payments };
      });
    },
  });
}
type Contract = NonNullable<ReturnType<typeof useContracts>["data"]>[number];

function useAwaitingContract(enabled: boolean) {
  return useQuery({
    queryKey: ["installments", "awaiting"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select(
          `id, invoice_number, customer_id, total, deposit_applied, created_at, customers(full_name), installment_contracts(id), payments(amount, status)`,
        )
        .eq("status", "approved")
        .eq("payment_type", "installments")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data
        .filter(
          (i) =>
            !i.installment_contracts ||
            (Array.isArray(i.installment_contracts) ? i.installment_contracts.length === 0 : false),
        )
        .map((i) => ({ ...i, balance: invoiceBalance(i.total, i.deposit_applied, i.payments) }))
        .filter((i) => i.balance > 0);
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["installments"] });
    qc.invalidateQueries({ queryKey: ["invoices"] });
    qc.invalidateQueries({ queryKey: ["invoice-finance"] });
  };
}

/** Interest stored on the invoice (only queried when the DB has the 0005 migration). */
function useInvoiceFinance(invoiceId: string | undefined, enabled: boolean) {
  const support = useFinanceChargeSupport().data ?? false;
  return useQuery({
    queryKey: ["invoice-finance", invoiceId],
    enabled: enabled && support && !!invoiceId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select("finance_charge")
        .eq("id", invoiceId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

function InstallmentsPage() {
  const perms = usePermissions();
  const { id, invoice: invoiceParam, customer: customerFilter } = Route.useSearch();
  const navigate = useNavigate({ from: "/installments" });
  const contracts = useContracts();
  const canCreate = perms.canFinance || perms.isManager;
  const awaiting = useAwaitingContract(canCreate);
  const [creating, setCreating] = useState<{
    id: string;
    number: string;
    balance: number;
    total: number;
  } | null>(null);
  const [q, setQ] = useState("");
  const handledInvoice = useRef<string | null>(null);

  useEffect(() => {
    if (!invoiceParam || handledInvoice.current === invoiceParam) return;
    const row = awaiting.data?.find((i) => i.id === invoiceParam);
    if (row) {
      handledInvoice.current = invoiceParam;
      setCreating({
        id: row.id,
        number: row.invoice_number,
        balance: row.balance,
        total: row.total,
      });
    }
  }, [invoiceParam, awaiting.data]);

  const all = contracts.data ?? [];
  const overdue = useMemo(
    () =>
      all
        .flatMap((c) =>
          c.rows.filter((r) => r.state === "overdue").map((r) => ({ contract: c, row: r })),
        )
        .sort((a, b) => b.row.daysLate - a.row.daysLate),
    [all],
  );
  const dueSoon = all.flatMap((c) => c.rows.filter((r) => r.state === "due_soon"));
  const buckets = ["1-30", "31-60", "61-90", "90+"].map((b) => ({
    b,
    amount: overdue
      .filter((o) => agingBucket(o.row.daysLate) === b)
      .reduce((s, o) => s + o.row.remaining, 0),
  }));
  const shown = all.filter((c) => {
    if (customerFilter && c.customer_id !== customerFilter) return false;
    const t = q.trim();
    return (
      !t ||
      c.contract_number.includes(t.toUpperCase()) ||
      (c.customers?.full_name ?? "").includes(t)
    );
  });
  const awaitingRows = (awaiting.data ?? []).filter(
    (i) => !customerFilter || i.customer_id === customerFilter,
  );

  return (
    <div>
      <PageHeader
        title="التقسيط والتحصيل"
        description="تقسيط مباشر من المعرض بجدول مرن لكل عقد. الدفعات تُخصم من أقدم قسط مستحق أولًا."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="عقود سارية"
          value={formatNumber(all.filter((c) => c.balance > 0).length)}
          icon={CreditCard}
          tone="lime"
        />
        <StatCard
          label="متأخرات"
          value={formatMoney(overdue.reduce((s, o) => s + o.row.remaining, 0))}
          tone="destructive"
          icon={AlertTriangle}
          hint={`${formatNumber(overdue.length)} قسط`}
        />
        <StatCard
          label="مستحق خلال 7 أيام"
          value={formatMoney(dueSoon.reduce((s, r) => s + r.remaining, 0))}
          tone="warning"
          icon={CalendarClock}
        />
        <StatCard
          label="إجمالي المتبقي على العقود"
          value={formatMoney(all.reduce((s, c) => s + Math.max(c.balance, 0), 0))}
          icon={Wallet}
        />
      </div>

      {canCreate && (awaiting.data?.length ?? 0) > 0 && (
        <div className="panel mb-6 p-4">
          <h3 className="mb-3 font-semibold">فواتير تقسيط بانتظار إنشاء العقد</h3>
          <div className="space-y-2">
            {awaiting.data?.map((i) => (
              <div
                key={i.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
              >
                <div>
                  <span className="font-mono text-lime" dir="ltr">
                    {i.invoice_number}
                  </span>{" "}
                  — {i.customers?.full_name} — متبقي {formatMoney(i.balance)}
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    setCreating({
                      id: i.id,
                      number: i.invoice_number,
                      balance: i.balance,
                      total: i.total,
                    })
                  }
                >
                  <FilePlus2 /> إنشاء عقد تقسيط
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Tabs defaultValue="contracts" dir="rtl">
        <TabsList>
          <TabsTrigger value="contracts">العقود</TabsTrigger>
          <TabsTrigger value="overdue">المتأخرات ({formatNumber(overdue.length)})</TabsTrigger>
        </TabsList>
        <TabsContent value="contracts" className="mt-4 space-y-3">
          <Input
            placeholder="بحث برقم العقد أو اسم العميل"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="max-w-sm"
          />
          {contracts.isLoading ? (
            <Skeleton className="h-64" />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="لا توجد عقود تقسيط"
              text="أنشئ فاتورة بنوع دفع «تقسيط» ثم أنشئ لها العقد من هنا."
            />
          ) : (
            <SimpleTable
              headers={["العقد", "العميل", "الفاتورة", "المتبقي", "القسط القادم", "المتأخر"]}
            >
              {shown.map((c) => {
                const next = c.rows.find((r) => r.remaining > 0);
                const late = c.rows
                  .filter((r) => r.state === "overdue")
                  .reduce((s, r) => s + r.remaining, 0);
                return (
                  <tr
                    key={c.id}
                    className="cursor-pointer border-t hover:bg-accent/20"
                    onClick={() => navigate({ search: { id: c.id } })}
                  >
                    <td className="p-3 font-mono text-xs text-lime" dir="ltr">
                      {c.contract_number}
                    </td>
                    <td className="p-3">{c.customers?.full_name}</td>
                    <td className="p-3 font-mono text-xs" dir="ltr">
                      {c.sales_invoices?.invoice_number}
                    </td>
                    <td className="p-3">
                      {c.balance > 0 ? (
                        formatMoney(c.balance)
                      ) : (
                        <Badge variant="success">مسدد بالكامل</Badge>
                      )}
                    </td>
                    <td className="p-3 text-xs">
                      {next ? `${formatDate(next.due_date)} — ${formatMoney(next.remaining)}` : "—"}
                    </td>
                    <td
                      className={
                        late > 0 ? "p-3 font-medium text-destructive" : "p-3 text-muted-foreground"
                      }
                    >
                      {formatMoney(late)}
                    </td>
                  </tr>
                );
              })}
            </SimpleTable>
          )}
        </TabsContent>
        <TabsContent value="overdue" className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {buckets.map((b) => (
              <div key={b.b} className="panel p-4">
                <div className="text-xs text-muted-foreground">متأخر {b.b} يوم</div>
                <div className="mt-1 font-display text-xl font-bold text-destructive">
                  {formatMoney(b.amount)}
                </div>
              </div>
            ))}
          </div>
          {overdue.length === 0 ? (
            <EmptyState icon={CalendarClock} title="لا توجد متأخرات" />
          ) : (
            <SimpleTable
              headers={[
                "العميل",
                "الموبايل",
                "العقد",
                "القسط",
                "الاستحقاق",
                "أيام التأخير",
                "المتبقي",
              ]}
            >
              {overdue.map(({ contract: c, row: r }) => {
                const phone =
                  c.customers?.customer_contacts.find((x) => x.is_primary)?.contact_value ??
                  c.customers?.customer_contacts[0]?.contact_value;
                return (
                  <tr
                    key={r.id}
                    className="cursor-pointer border-t hover:bg-accent/20"
                    onClick={() => navigate({ search: { id: c.id } })}
                  >
                    <td className="p-3">{c.customers?.full_name}</td>
                    <td className="p-3 font-mono text-xs" dir="ltr">
                      {phone ?? "—"}
                    </td>
                    <td className="p-3 font-mono text-xs text-lime" dir="ltr">
                      {c.contract_number}
                    </td>
                    <td className="p-3">#{r.seq}</td>
                    <td className="p-3 text-xs">{formatDate(r.due_date)}</td>
                    <td className="p-3 text-destructive">{formatNumber(r.daysLate)}</td>
                    <td className="p-3 font-medium">{formatMoney(r.remaining)}</td>
                  </tr>
                );
              })}
            </SimpleTable>
          )}
        </TabsContent>
      </Tabs>

      {creating && (
        <ContractDialog
          invoice={creating}
          onClose={() => setCreating(null)}
          onCreated={(cid) => navigate({ search: { id: cid } })}
        />
      )}
      <ContractSheet
        contract={all.find((c) => c.id === id)}
        onClose={() => navigate({ search: {} })}
      />
    </div>
  );
}

function ScheduleForm({
  balance,
  deduct = 0,
  onSubmit,
  pending,
  submitLabel,
  withGuarantor,
  withReason,
  withInterest,
}: {
  balance: number;
  deduct?: number;
  onSubmit: (v: {
    count: number;
    first: string;
    interval: number;
    gName: string;
    gPhone: string;
    notes: string;
    pct?: number;
  }) => void;
  pending: boolean;
  submitLabel: string;
  withGuarantor?: boolean;
  withReason?: boolean;
  withInterest?: boolean;
}) {
  const settings = settingsFromRows(useSettings().data);
  const interestSupport = useFinanceChargeSupport().data ?? false;
  const [count, setCount] = useState("12");
  const [interval, setInterval] = useState("1");
  const [pct, setPct] = useState("0");
  const maxPct = settings.installment_interest_max_pct || 50;
  const n = Math.max(Number(count) || 0, 0);
  const useInterest = !!withInterest && interestSupport;
  const plan = installmentPlan(balance, useInterest ? Number(pct) || 0 : 0, n, deduct);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        onSubmit({
          count: n,
          first: String(fd.get("first")),
          interval: Number(interval),
          gName: String(fd.get("g_name") || ""),
          gPhone: String(fd.get("g_phone") || ""),
          notes: String(fd.get("notes") || ""),
          pct: useInterest ? Number(pct) || 0 : 0,
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="عدد الأقساط *">
          <Input
            type="number"
            min={1}
            max={settings.installment_max_months || 36}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            required
            dir="ltr"
          />
        </FormField>
        <FormField label="كل كام شهر">
          <Input
            type="number"
            min={1}
            max={12}
            value={interval}
            onChange={(e) => setInterval(e.target.value)}
            required
            dir="ltr"
          />
        </FormField>
        <FormField label="أول قسط *">
          <Input name="first" type="date" required dir="ltr" />
        </FormField>
      </div>
      {useInterest && (
        <FormField label={`نسبة الفائدة % (حتى ${formatNumber(maxPct)}%)`}>
          <Input
            type="number"
            min={0}
            max={maxPct}
            step="0.01"
            value={pct}
            onChange={(e) => setPct(e.target.value)}
            dir="ltr"
          />
        </FormField>
      )}
      <div className="rounded-lg border bg-surface-2/40 p-3 text-sm">
        <Row label="المبلغ الممول">{formatMoney(Math.max(balance - deduct, 0))}</Row>
        {plan.charge > 0 && (
          <Row label={`فائدة ${formatNumber(Number(pct) || 0)}%`}>{formatMoney(plan.charge)}</Row>
        )}
        <Row label="إجمالي التقسيط">{formatMoney(plan.total)}</Row>
        <Row label={`${formatNumber(n)} قسط × ${formatMoney(plan.per)}`}>
          {n > 1 ? `الأخير ${formatMoney(plan.last)}` : ""}
        </Row>
      </div>
      {withGuarantor && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="اسم الضامن">
            <Input name="g_name" />
          </FormField>
          <FormField label="موبايل الضامن">
            <Input name="g_phone" dir="ltr" />
          </FormField>
        </div>
      )}
      <FormField label={withReason ? "سبب إعادة الجدولة *" : "ملاحظات"}>
        <Textarea name="notes" rows={2} required={withReason} />
      </FormField>
      <Button disabled={pending || n < 1}>
        {pending && <Loader2 className="animate-spin" />} {submitLabel}
      </Button>
    </form>
  );
}

function ContractDialog({
  invoice,
  onClose,
  onCreated,
}: {
  invoice: { id: string; number: string; balance: number; total: number };
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const invalidate = useInvalidate();
  const m = useMutation({
    mutationFn: async (v: {
      count: number;
      first: string;
      interval: number;
      gName: string;
      gPhone: string;
      notes: string;
      pct?: number;
    }) => {
      const pct = v.pct ?? 0;
      if (pct > 0) {
        const { error: chargeError } = await supabase.rpc("set_invoice_finance_pct", {
          p_invoice_id: invoice.id,
          p_pct: pct,
        });
        if (chargeError) throw chargeError;
      }
      const { data, error } = await supabase.rpc("create_installment_contract", {
        p_invoice_id: invoice.id,
        p_count: v.count,
        p_first_due: v.first,
        p_interval_months: v.interval,
        p_guarantor_name: v.gName,
        p_guarantor_phone: v.gPhone,
        p_notes: v.notes,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (cid) => {
      toast.success("تم إنشاء عقد التقسيط وجدول الأقساط");
      invalidate();
      onClose();
      if (cid) onCreated(cid);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>عقد تقسيط للفاتورة {invoice.number}</DialogTitle>
          <DialogDescription>
            المقدم والعربون المدفوعين يُخصمان أولًا. يمكنك إضافة فائدة على المبلغ المتبقي قبل إنشاء
            العقد.
          </DialogDescription>
        </DialogHeader>
        <ScheduleForm
          balance={invoice.total}
          deduct={Math.max(invoice.total - invoice.balance, 0)}
          onSubmit={(v) => m.mutate(v)}
          pending={m.isPending}
          submitLabel="إنشاء العقد"
          withGuarantor
          withInterest
        />
      </DialogContent>
    </Dialog>
  );
}

function ContractSheet({
  contract: c,
  onClose,
}: {
  contract: Contract | undefined;
  onClose: () => void;
}) {
  const perms = usePermissions();
  const invalidate = useInvalidate();
  const [payOpen, setPayOpen] = useState(false);
  const [reOpen, setReOpen] = useState(false);
  const re = useMutation({
    mutationFn: async (v: { count: number; first: string; interval: number; notes: string }) => {
      const { error } = await supabase.rpc("reschedule_contract", {
        p_contract_id: c!.id,
        p_count: v.count,
        p_first_due: v.first,
        p_interval_months: v.interval,
        p_reason: v.notes,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت إعادة الجدولة — الجدول القديم محفوظ");
      invalidate();
      setReOpen(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const invoiceFinance = useInvoiceFinance(c?.invoice_id, !!c);
  if (!c) return null;
  const finance = Number(invoiceFinance.data?.finance_charge ?? 0);
  const invoiceTotal = Number(c.sales_invoices?.total ?? 0);
  const versions = [...new Set(c.installment_schedule.map((s) => s.version))]
    .filter((v) => v !== c.current_version)
    .sort((a, b) => b - a);
  const nextDue = c.rows.find((r) => r.remaining > 0);

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-2xl" dir="rtl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-3">
            <span className="font-mono text-lime" dir="ltr">
              {c.contract_number}
            </span>
            {c.balance <= 0 ? (
              <Badge variant="success">مسدد بالكامل</Badge>
            ) : (
              <Badge variant="info">ساري</Badge>
            )}
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-8">
          <div className="panel p-4">
            <Row label="العميل">
              <Link
                to="/customers/$id"
                params={{ id: c.customer_id }}
                className="text-lime hover:underline"
              >
                {c.customers?.full_name}
              </Link>
            </Row>
            <Row label="الفاتورة">
              <span dir="ltr">{c.sales_invoices?.invoice_number}</span>
            </Row>
            {finance > 0 && (
              <>
                <Row label="قيمة الفاتورة قبل الفائدة">
                  {formatMoney(Math.max(invoiceTotal - finance, 0))}
                </Row>
                <Row label="فائدة التقسيط">
                  <span className="text-warning">{formatMoney(finance)}</span>
                </Row>
              </>
            )}
            <Row label="إجمالي الفاتورة">{formatMoney(invoiceTotal)}</Row>
            <Row label="المبلغ المقسط (النسخة الحالية)">{formatMoney(c.financed_amount)}</Row>
            <Row label="المتبقي على الفاتورة">{formatMoney(c.balance)}</Row>
            {c.guarantor_name && (
              <Row label="الضامن">
                {c.guarantor_name}{" "}
                {c.guarantor_phone && <span dir="ltr">({c.guarantor_phone})</span>}
              </Row>
            )}
            <Row label="نسخة الجدول">{formatNumber(c.current_version)}</Row>
            {c.notes && <Row label="ملاحظات">{c.notes}</Row>}
          </div>

          <div className="flex flex-wrap gap-2">
            {perms.canCollect && c.balance > 0 && (
              <Button onClick={() => setPayOpen(true)}>
                <Wallet /> تحصيل قسط
              </Button>
            )}
            {(perms.isManager || perms.canFinance) && c.balance > 0 && (
              <Button variant="outline" onClick={() => setReOpen(true)}>
                <CalendarSync /> إعادة جدولة
              </Button>
            )}
          </div>

          <div>
            <h3 className="mb-2 font-semibold">جدول الأقساط</h3>
            <ScheduleTable rows={c.rows} />
          </div>

          {versions.length > 0 && (
            <div>
              <h3 className="mb-2 font-semibold">جداول سابقة (محفوظة)</h3>
              {versions.map((v) => {
                const rows = c.installment_schedule
                  .filter((s) => s.version === v)
                  .sort((a, b) => a.seq - b.seq);
                return (
                  <details key={v} className="mb-2 rounded-lg border p-3 text-sm">
                    <summary className="cursor-pointer">
                      النسخة {formatNumber(v)} — {rows[0]?.reason ?? ""} —{" "}
                      {formatNumber(rows.length)} قسط
                    </summary>
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {rows.map((r) => (
                        <li key={r.id}>
                          #{r.seq} — {formatDate(r.due_date)} — {formatMoney(r.amount)}
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
          )}

          <div>
            <h3 className="mb-2 font-semibold">الإيصالات على الفاتورة</h3>
            <PaymentsTable payments={c.payments} invalidate={invalidate} />
          </div>
        </div>
        <PaymentDialog
          open={payOpen}
          onOpenChange={setPayOpen}
          target={{ invoiceId: c.invoice_id, title: `تحصيل على العقد ${c.contract_number}` }}
          suggested={nextDue?.remaining}
          invalidate={invalidate}
        />
        <Dialog open={reOpen} onOpenChange={setReOpen}>
          <DialogContent dir="rtl" className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>إعادة جدولة {c.contract_number}</DialogTitle>
              <DialogDescription>
                المتبقي الحالي يُقسط بجدول جديد، والجدول القديم يبقى في السجل.
              </DialogDescription>
            </DialogHeader>
            <ScheduleForm
              balance={c.balance}
              onSubmit={(v) => re.mutate(v)}
              pending={re.isPending}
              submitLabel="حفظ الجدول الجديد"
              withReason
            />
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}

function ScheduleTable({ rows }: { rows: AllocatedRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="text-muted-foreground">
          <tr className="text-right">
            <th className="p-2 font-medium">#</th>
            <th className="p-2 font-medium">الاستحقاق</th>
            <th className="p-2 font-medium">القسط</th>
            <th className="p-2 font-medium">المدفوع</th>
            <th className="p-2 font-medium">المتبقي</th>
            <th className="p-2 font-medium">الحالة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t">
              <td className="p-2">{formatNumber(r.seq)}</td>
              <td className="p-2 text-xs">{formatDate(r.due_date)}</td>
              <td className="p-2">{formatMoney(r.amount)}</td>
              <td className="p-2">{formatMoney(r.paid)}</td>
              <td className="p-2">{formatMoney(r.remaining)}</td>
              <td className="p-2">
                <Badge variant={SCHEDULE_STATES[r.state].tone}>
                  {SCHEDULE_STATES[r.state].label}
                </Badge>
                {r.daysLate > 0 && (
                  <span className="mr-1 text-[11px] text-destructive">
                    {formatNumber(r.daysLate)} يوم
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
