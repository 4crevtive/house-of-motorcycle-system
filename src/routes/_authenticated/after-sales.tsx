import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { FileCheck2, Loader2, MessageSquareWarning, Plus, ShieldCheck, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, FormField, NativeSelect, PageHeader, StatCard } from "@/components/app/ui";
import { CustomerPicker, SimpleTable } from "@/components/app/sales-ui";
import {
  CASE_STATUSES,
  CASE_TYPES,
  PAPERWORK_STATUSES,
  PRIORITIES,
  formatDate,
  formatDateTime,
  formatNumber,
  settingsFromRows,
  warrantyUntil,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaff, useStaffName } from "@/lib/session";
import { useSettings, variantLabel } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/after-sales")({
  head: () => ({
    meta: [
      { title: "ما بعد البيع والأوراق — العامرية موتو" },
      { name: "description", content: "متابعة أوراق وترخيص كل مركبة، الضمان، الشكاوى والصيانة، وتقييم رضا العملاء." },
    ],
  }),
  component: AfterSalesPage,
});

const UNIT = "chassis_number, engine_number, product_variants(variant_code, color, product_models(name, brands(name)))";

function useDelivered() {
  return useQuery({
    queryKey: ["after-sales", "delivered"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select(`id, invoice_number, delivered_at, customer_id, customers(full_name), sales_invoice_lines(vehicle_unit_id, vehicle_units(${UNIT})), customer_feedback(id, rating, comment)`)
        .eq("delivery_status", "delivered")
        .order("delivered_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

function AfterSalesPage() {
  const perms = usePermissions();
  const canEdit = perms.isCrmUser || perms.canManageInventory;
  const qc = useQueryClient();
  const staffName = useStaffName();
  const settings = settingsFromRows(useSettings().data);
  const delivered = useDelivered();
  const [caseOpen, setCaseOpen] = useState(false);
  const [editCase, setEditCase] = useState<string | null>(null);
  const [rateInvoice, setRateInvoice] = useState<{ id: string; customerId: string; number: string } | null>(null);

  const paperwork = useQuery({
    queryKey: ["after-sales", "paperwork"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_paperwork")
        .select(`*, vehicle_units(${UNIT}), sales_invoices(invoice_number, delivered_at, customers(full_name))`)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const cases = useQuery({
    queryKey: ["after-sales", "cases"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_cases")
        .select(`*, customers(full_name), vehicle_units(chassis_number)`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const updatePaper = useMutation({
    mutationFn: async ({ unitId, status }: { unitId: string; status: string }) => {
      const { error } = await supabase.from("unit_paperwork").update({ status }).eq("vehicle_unit_id", unitId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم تحديث حالة الأوراق");
      qc.invalidateQueries({ queryKey: ["after-sales"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const now = new Date();
  const warrantyRows = (delivered.data ?? []).flatMap((i) =>
    i.sales_invoice_lines.map((l) => {
      const until = warrantyUntil(i.delivered_at as string, settings.warranty_months);
      return { key: l.vehicle_unit_id, invoice: i, unit: l.vehicle_units, until, active: until > now };
    }),
  );
  const ratings = (delivered.data ?? []).flatMap((i) => (i.customer_feedback ? [i.customer_feedback] : [])).flat();
  const avg = ratings.length ? ratings.reduce((s, r) => s + r.rating, 0) / ratings.length : 0;
  const openCases = (cases.data ?? []).filter((c) => c.status === "open" || c.status === "in_progress");
  const pendingPaper = (paperwork.data ?? []).filter((p) => p.status !== "handed_to_customer");

  return (
    <div>
      <PageHeader
        title="ما بعد البيع والأوراق"
        description="كل مركبة مُسلَّمة تظهر هنا تلقائيًا لمتابعة الترخيص والضمان والشكاوى."
        actions={
          canEdit && (
            <Button onClick={() => setCaseOpen(true)}>
              <Plus /> شكوى / طلب صيانة
            </Button>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="أوراق لم تكتمل" value={formatNumber(pendingPaper.length)} tone="warning" icon={FileCheck2} />
        <StatCard label="مركبات داخل الضمان" value={formatNumber(warrantyRows.filter((w) => w.active).length)} tone="success" icon={ShieldCheck} hint={`مدة الضمان ${formatNumber(settings.warranty_months)} شهر`} />
        <StatCard label="شكاوى وطلبات مفتوحة" value={formatNumber(openCases.length)} tone="destructive" icon={MessageSquareWarning} />
        <StatCard label="متوسط رضا العملاء" value={ratings.length ? `${avg.toFixed(1)} / 5` : "—"} tone="lime" icon={Star} hint={`${formatNumber(ratings.length)} تقييم`} />
      </div>

      <Tabs defaultValue="paperwork" dir="rtl">
        <TabsList>
          <TabsTrigger value="paperwork">الأوراق والترخيص</TabsTrigger>
          <TabsTrigger value="cases">الشكاوى والصيانة</TabsTrigger>
          <TabsTrigger value="warranty">الضمان</TabsTrigger>
          <TabsTrigger value="feedback">تقييم العملاء</TabsTrigger>
        </TabsList>

        <TabsContent value="paperwork" className="mt-4">
          {paperwork.isLoading ? (
            <Skeleton className="h-48" />
          ) : (paperwork.data?.length ?? 0) === 0 ? (
            <EmptyState icon={FileCheck2} title="لا توجد مركبات مُسلَّمة بعد" />
          ) : (
            <SimpleTable headers={["العميل", "المركبة", "الشاسيه", "الفاتورة", "تاريخ التسليم", "حالة الأوراق", "آخر تحديث"]}>
              {paperwork.data?.map((p) => (
                <tr key={p.vehicle_unit_id} className="border-t">
                  <td className="p-3">{p.sales_invoices?.customers?.full_name}</td>
                  <td className="p-3">{variantLabel(p.vehicle_units?.product_variants)}</td>
                  <td className="p-3 font-mono text-xs" dir="ltr">{p.vehicle_units?.chassis_number}</td>
                  <td className="p-3 font-mono text-xs" dir="ltr">{p.sales_invoices?.invoice_number}</td>
                  <td className="p-3 text-xs">{formatDate(p.sales_invoices?.delivered_at)}</td>
                  <td className="p-3">
                    {canEdit ? (
                      <NativeSelect value={p.status} onChange={(e) => updatePaper.mutate({ unitId: p.vehicle_unit_id, status: e.target.value })} className="min-w-44">
                        {PAPERWORK_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </NativeSelect>
                    ) : (
                      <Badge variant={PAPERWORK_STATUSES.find((s) => s.value === p.status)?.tone ?? "muted"}>
                        {PAPERWORK_STATUSES.find((s) => s.value === p.status)?.label}
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-xs">{p.updated_by ? `${staffName(p.updated_by)} — ${formatDateTime(p.updated_at)}` : "—"}</td>
                </tr>
              ))}
            </SimpleTable>
          )}
        </TabsContent>

        <TabsContent value="cases" className="mt-4">
          {(cases.data?.length ?? 0) === 0 ? (
            <EmptyState icon={MessageSquareWarning} title="لا توجد شكاوى أو طلبات" />
          ) : (
            <SimpleTable headers={["الرقم", "العميل", "النوع", "الأولوية", "الوصف", "المسؤول", "الحالة", ""]}>
              {cases.data?.map((c) => (
                <tr key={c.id} className="border-t align-top">
                  <td className="p-3 font-mono text-xs text-lime" dir="ltr">{c.case_number}</td>
                  <td className="p-3">
                    {c.customers?.full_name}
                    {c.vehicle_units && <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">{c.vehicle_units.chassis_number}</div>}
                  </td>
                  <td className="p-3">{CASE_TYPES[c.case_type]}</td>
                  <td className="p-3">{PRIORITIES[c.priority]}</td>
                  <td className="max-w-xs p-3 text-xs">
                    {c.description}
                    {c.resolution && <div className="mt-1 text-success">الحل: {c.resolution}</div>}
                  </td>
                  <td className="p-3 text-xs">{staffName(c.assigned_to)}</td>
                  <td className="p-3"><Badge variant={CASE_STATUSES[c.status]?.tone ?? "muted"}>{CASE_STATUSES[c.status]?.label}</Badge></td>
                  <td className="p-3">{canEdit && <Button size="sm" variant="outline" onClick={() => setEditCase(c.id)}>تحديث</Button>}</td>
                </tr>
              ))}
            </SimpleTable>
          )}
        </TabsContent>

        <TabsContent value="warranty" className="mt-4">
          <SimpleTable headers={["العميل", "المركبة", "الشاسيه", "التسليم", "الضمان حتى", "الحالة"]}>
            {warrantyRows.map((w) => (
              <tr key={w.key} className="border-t">
                <td className="p-3">{w.invoice.customers?.full_name}</td>
                <td className="p-3">{variantLabel(w.unit?.product_variants)}</td>
                <td className="p-3 font-mono text-xs" dir="ltr">{w.unit?.chassis_number}</td>
                <td className="p-3 text-xs">{formatDate(w.invoice.delivered_at)}</td>
                <td className="p-3 text-xs">{formatDate(w.until.toISOString())}</td>
                <td className="p-3"><Badge variant={w.active ? "success" : "muted"}>{w.active ? "ساري" : "منتهي"}</Badge></td>
              </tr>
            ))}
          </SimpleTable>
        </TabsContent>

        <TabsContent value="feedback" className="mt-4">
          <SimpleTable headers={["الفاتورة", "العميل", "التسليم", "التقييم", "تعليق", ""]}>
            {(delivered.data ?? []).map((i) => {
              const fb = Array.isArray(i.customer_feedback) ? i.customer_feedback[0] : i.customer_feedback;
              return (
                <tr key={i.id} className="border-t">
                  <td className="p-3 font-mono text-xs" dir="ltr">{i.invoice_number}</td>
                  <td className="p-3">{i.customers?.full_name}</td>
                  <td className="p-3 text-xs">{formatDate(i.delivered_at)}</td>
                  <td className="p-3 text-lime">{fb ? "★".repeat(fb.rating) + "☆".repeat(5 - fb.rating) : "—"}</td>
                  <td className="p-3 text-xs">{fb?.comment ?? "—"}</td>
                  <td className="p-3">
                    {!fb && perms.isCrmUser && (
                      <Button size="sm" variant="outline" onClick={() => setRateInvoice({ id: i.id, customerId: i.customer_id, number: i.invoice_number })}>
                        <Star /> تسجيل تقييم
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </SimpleTable>
        </TabsContent>
      </Tabs>

      {caseOpen && <NewCaseDialog onClose={() => setCaseOpen(false)} delivered={delivered.data ?? []} />}
      {editCase && <EditCaseDialog caseRow={cases.data?.find((c) => c.id === editCase)} onClose={() => setEditCase(null)} />}
      {rateInvoice && <RateDialog invoice={rateInvoice} onClose={() => setRateInvoice(null)} />}
    </div>
  );
}

type Delivered = NonNullable<ReturnType<typeof useDelivered>["data"]>;

function NewCaseDialog({ onClose, delivered }: { onClose: () => void; delivered: Delivered }) {
  const qc = useQueryClient();
  const { data: staff } = useStaff();
  const [customerId, setCustomerId] = useState("");
  const units = delivered.filter((i) => i.customer_id === customerId).flatMap((i) => i.sales_invoice_lines.map((l) => ({ ...l, invoiceId: i.id })));
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { data: auth } = await supabase.auth.getUser();
      const unitId = String(fd.get("unit") || "");
      const assigned = String(fd.get("assigned") || "");
      const { error } = await supabase.from("service_cases").insert({
        customer_id: customerId,
        vehicle_unit_id: unitId || null,
        invoice_id: units.find((u) => u.vehicle_unit_id === unitId)?.invoiceId ?? null,
        case_type: String(fd.get("type")),
        priority: String(fd.get("priority")),
        description: String(fd.get("description")),
        assigned_to: assigned || null,
        created_by: auth.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم تسجيل الطلب");
      qc.invalidateQueries({ queryKey: ["after-sales"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>شكوى أو طلب صيانة / ضمان</DialogTitle>
          <DialogDescription>اربط الطلب بالمركبة لو العميل اشترى من المعرض.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(new FormData(e.currentTarget)); }}>
          <FormField label="العميل *">
            <CustomerPicker value={customerId} onChange={setCustomerId} />
          </FormField>
          {units.length > 0 && (
            <FormField label="المركبة">
              <NativeSelect name="unit" defaultValue={units[0]?.vehicle_unit_id}>
                <option value="">بدون</option>
                {units.map((u) => (
                  <option key={u.vehicle_unit_id} value={u.vehicle_unit_id}>{variantLabel(u.vehicle_units?.product_variants)} — {u.vehicle_units?.chassis_number}</option>
                ))}
              </NativeSelect>
            </FormField>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="النوع">
              <NativeSelect name="type" defaultValue="complaint">
                {Object.entries(CASE_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="الأولوية">
              <NativeSelect name="priority" defaultValue="normal">
                {Object.entries(PRIORITIES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField label="المسؤول">
            <NativeSelect name="assigned" defaultValue="">
              <option value="">غير محدد</option>
              {(staff ?? []).filter((s) => s.is_active && s.roles.length > 0).map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="الوصف *">
            <Textarea name="description" rows={3} required />
          </FormField>
          <Button disabled={m.isPending || !customerId}>{m.isPending && <Loader2 className="animate-spin" />} حفظ</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditCaseDialog({ caseRow, onClose }: { caseRow: { id: string; status: string; resolution: string | null; case_number: string } | undefined; onClose: () => void }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { error } = await supabase
        .from("service_cases")
        .update({ status: String(fd.get("status")), resolution: String(fd.get("resolution") || "") || null })
        .eq("id", caseRow!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم التحديث");
      qc.invalidateQueries({ queryKey: ["after-sales"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!caseRow) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>تحديث {caseRow.case_number}</DialogTitle>
          <DialogDescription>غيّر الحالة واكتب ما تم مع العميل.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(new FormData(e.currentTarget)); }}>
          <FormField label="الحالة">
            <NativeSelect name="status" defaultValue={caseRow.status}>
              {Object.entries(CASE_STATUSES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="الحل / ما تم">
            <Textarea name="resolution" rows={3} defaultValue={caseRow.resolution ?? ""} />
          </FormField>
          <Button disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />} حفظ</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RateDialog({ invoice, onClose }: { invoice: { id: string; customerId: string; number: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const [rating, setRating] = useState(5);
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase.from("customer_feedback").insert({
        invoice_id: invoice.id,
        customer_id: invoice.customerId,
        rating,
        comment: String(fd.get("comment") || "") || null,
        created_by: auth.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم حفظ التقييم");
      qc.invalidateQueries({ queryKey: ["after-sales"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>تقييم العميل — {invoice.number}</DialogTitle>
          <DialogDescription>اسأل العميل عن تجربته بعد الاستلام.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(new FormData(e.currentTarget)); }}>
          <div className="flex justify-center gap-2" dir="ltr">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n}`} className={n <= rating ? "text-3xl text-lime" : "text-3xl text-muted-foreground"}>
                ★
              </button>
            ))}
          </div>
          <FormField label="تعليق">
            <Input name="comment" />
          </FormField>
          <Button disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />} حفظ</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
