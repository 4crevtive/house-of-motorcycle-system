import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  CalendarCheck,
  CreditCard,
  Pencil,
  Phone,
  Plus,
  Receipt,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FollowUpBadge, FormField, NativeSelect, PageHeader, StageBadge } from "@/components/app/ui";
import {
  CUSTOMER_TYPES,
  LEAD_SOURCES,
  allocateSchedule,
  cairoToday,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  invoiceBalance,
  normalizePhone,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/customers/$id")({
  head: () => ({ meta: brandPageMeta("ملف العميل 360", "بيانات العميل ووسائل التواصل والفرص والمبيعات في مكان واحد.") }),
  component: Customer360,
});

function Customer360() {
  const { id } = Route.useParams();
  const perms = usePermissions();
  const staffName = useStaffName();
  const qc = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [newPhone, setNewPhone] = useState("");

  const q = useQuery({
    queryKey: ["customers", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customers")
        .select("*, customer_contacts(*), leads(id, lead_number, stage, source, owner_user_id, created_at, sale_value), follow_ups(id, due_at, status, notes, lead_id)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const book = useQuery({
    queryKey: ["customers", id, "book"],
    queryFn: async () => {
      const [invoices, reservations, contracts] = await Promise.all([
        supabase
          .from("sales_invoices")
          .select(
            `id, invoice_number, status, payment_type, total, deposit_applied, created_at,
             installment_contracts(id, contract_number), payments(amount, status)`,
          )
          .eq("customer_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("reservations")
          .select(
            `id, reservation_number, status, agreed_price, deposit_required, expires_at, created_at,
             vehicle_units(chassis_number, product_variants(variant_code, product_models(name)))`,
          )
          .eq("customer_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("installment_contracts")
          .select(
            `id, contract_number, invoice_id, financed_amount, current_version, created_at,
             installment_schedule(id, version, seq, due_date, amount)`,
          )
          .eq("customer_id", id)
          .order("created_at", { ascending: false }),
      ]);
      if (invoices.error) throw invoices.error;
      if (reservations.error) throw reservations.error;
      if (contracts.error) throw contracts.error;
      return {
        invoices: invoices.data,
        reservations: reservations.data,
        contracts: contracts.data,
      };
    },
  });

  const update = useMutation({
    mutationFn: async (fd: FormData) => {
      const budget = String(fd.get("estimated_budget") || "");
      const { error } = await supabase
        .from("customers")
        .update({
          full_name: String(fd.get("full_name")),
          city: String(fd.get("city") || "") || null,
          area: String(fd.get("area") || "") || null,
          address: String(fd.get("address") || "") || null,
          customer_type: String(fd.get("customer_type")),
          estimated_budget: budget ? Number(budget) : null,
          interests: String(fd.get("interests") || "") || null,
          notes: String(fd.get("notes") || "") || null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حفظ بيانات العميل"); setEditOpen(false); qc.invalidateQueries({ queryKey: ["customers"] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const addContact = useMutation({
    mutationFn: async () => {
      const norm = normalizePhone(newPhone);
      if (!norm || norm.length < 8) throw new Error("رقم غير صحيح");
      const { data: dup } = await supabase.from("customer_contacts").select("customer_id").eq("normalized_value", norm).limit(1);
      if (dup?.[0] && dup[0].customer_id !== id) throw new Error("هذا الرقم مسجل لعميل آخر — راجع الدمج مع المدير");
      const { error } = await supabase.from("customer_contacts").insert({ customer_id: id, contact_value: newPhone.trim(), contact_type: "mobile" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تمت إضافة الرقم"); setNewPhone(""); qc.invalidateQueries({ queryKey: ["customers", id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.isLoading) return <Skeleton className="h-96" />;
  const c = q.data;
  if (!c) return <p className="text-muted-foreground">العميل غير موجود.</p>;
  const won = c.leads.filter((l) => l.stage === "won");
  const invoices = book.data?.invoices ?? [];
  const reservations = book.data?.reservations ?? [];
  const contracts = book.data?.contracts ?? [];
  const outstanding = invoices
    .filter((i) => i.status !== "cancelled")
    .reduce((s, i) => s + Math.max(invoiceBalance(i.total, i.deposit_applied, i.payments), 0), 0);
  const activeReservations = reservations.filter(
    (r) => r.status === "draft" || r.status === "confirmed",
  );

  return (
    <div>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowRight className="h-4 w-4" /> العملاء
      </Link>
      <PageHeader
        title={c.full_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs">{c.customer_code}</span>
            <Badge variant={c.customer_type === "regular" ? "lime" : "muted"}>{CUSTOMER_TYPES[c.customer_type]}</Badge>
            {won.length > 0 && <Badge variant="success">عميل عائد — {won.length} عملية شراء</Badge>}
            {outstanding > 0 && <Badge variant="warning">متبقي {formatMoney(outstanding)}</Badge>}
            {activeReservations.length > 0 && (
              <Badge variant="info">{formatNumber(activeReservations.length)} حجز ساري</Badge>
            )}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {perms.isCrmUser && (
              <>
                <Button asChild>
                  <Link to="/sales" search={{ customer: c.id }}>
                    <Receipt /> بيع جديد
                  </Link>
                </Button>
                <Button variant="secondary" asChild>
                  <Link to="/reservations" search={{ customer: c.id }}>
                    <CalendarCheck /> حجز
                  </Link>
                </Button>
                {(perms.canFinance || perms.isManager) && (
                  <Button variant="outline" asChild>
                    <Link to="/installments" search={{ customer: c.id }}>
                      <CreditCard /> تقسيط
                    </Link>
                  </Button>
                )}
              </>
            )}
            {perms.isCrmUser && (
              <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil /> تعديل</Button>
            )}
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="panel space-y-4 p-5 text-sm">
          <h3 className="font-semibold">أرقام التواصل</h3>
          <ul className="space-y-2">
            {c.customer_contacts.map((cc) => (
              <li key={cc.id} className="flex items-center justify-between">
                <a href={`tel:${cc.contact_value}`} className="flex items-center gap-2 text-lime hover:underline">
                  <Phone className="h-4 w-4" /> <span className="ltr-nums">{cc.contact_value}</span>
                </a>
                {cc.is_primary && <Badge variant="muted">أساسي</Badge>}
              </li>
            ))}
          </ul>
          {perms.isCrmUser && (
            <div className="flex gap-2">
              <Input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="رقم إضافي" dir="ltr" />
              <Button size="icon" variant="secondary" onClick={() => addContact.mutate()} disabled={!newPhone || addContact.isPending} aria-label="إضافة رقم">
                <Plus />
              </Button>
            </div>
          )}
          <div className="space-y-2 border-t pt-4">
            <Row label="المدينة" value={c.city} />
            <Row label="المنطقة" value={c.area} />
            <Row label="العنوان" value={c.address} />
            <Row label="الميزانية" value={c.estimated_budget ? formatMoney(c.estimated_budget) : null} />
            <Row label="الاهتمامات" value={c.interests} />
            <Row label="ملاحظات" value={c.notes} />
            <Row label="تاريخ التسجيل" value={formatDate(c.created_at)} />
          </div>
        </section>

        <div className="space-y-6 xl:col-span-2">
          <section className="panel p-5">
            <h3 className="mb-4 font-semibold">الفرص ({c.leads.length})</h3>
            <ul className="divide-y">
              {c.leads.map((l) => (
                <li key={l.id}>
                  <Link to="/leads/$id" params={{ id: l.id }} className="-mx-2 flex flex-wrap items-center gap-3 rounded-md px-2 py-3 hover:bg-accent/30">
                    <span className="font-mono text-xs text-lime">{l.lead_number}</span>
                    <StageBadge stage={l.stage} />
                    <span className="text-sm">{LEAD_SOURCES[l.source]}</span>
                    <span className="text-sm text-muted-foreground">{staffName(l.owner_user_id)}</span>
                    {l.sale_value && <span className="text-sm">{formatMoney(l.sale_value)}</span>}
                    <span className="mr-auto text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel p-5">
            <h3 className="mb-4 font-semibold">المتابعات</h3>
            {c.follow_ups.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد متابعات.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {[...c.follow_ups].sort((a, b) => b.due_at.localeCompare(a.due_at)).map((f) => (
                  <li key={f.id} className="flex items-center gap-3">
                    <FollowUpBadge dueAt={f.due_at} status={f.status} />
                    <span>{f.notes || "متابعة"}</span>
                    <span className="mr-auto text-xs text-muted-foreground">{formatDateTime(f.due_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">الفواتير والمبيعات ({invoices.length})</h3>
              <Button size="sm" variant="ghost" asChild>
                <Link to="/sales" search={{ customer: c.id }}>بيع جديد</Link>
              </Button>
            </div>
            {book.isLoading ? (
              <Skeleton className="h-24" />
            ) : invoices.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد فواتير بعد.</p>
            ) : (
              <ul className="divide-y text-sm">
                {invoices.map((i) => {
                  const balance = invoiceBalance(i.total, i.deposit_applied, i.payments);
                  const contractRows = i.installment_contracts;
                  const contract = Array.isArray(contractRows) ? contractRows[0] : contractRows;
                  return (
                    <li key={i.id}>
                      <Link
                        to="/sales"
                        search={{ id: i.id }}
                        className="-mx-2 flex flex-wrap items-center gap-3 rounded-md px-2 py-3 hover:bg-accent/30"
                      >
                        <span className="font-mono text-xs text-lime" dir="ltr">{i.invoice_number}</span>
                        <Badge variant={i.status === "approved" ? "success" : i.status === "cancelled" ? "destructive" : "warning"}>
                          {i.status === "approved" ? "معتمدة" : i.status === "cancelled" ? "ملغاة" : "بانتظار الموافقة"}
                        </Badge>
                        {i.payment_type === "installments" && <Badge variant="info">تقسيط</Badge>}
                        {contract && (
                          <span className="text-xs text-muted-foreground">عقد {contract.contract_number}</span>
                        )}
                        <span className="text-xs text-muted-foreground">{formatDate(i.created_at)}</span>
                        <span className="mr-auto font-medium">{formatMoney(i.total)}</span>
                        <span className={balance > 0 ? "text-xs text-destructive" : "text-xs text-success"}>
                          {balance > 0 ? `متبقي ${formatMoney(balance)}` : "مسددة"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">عقود التقسيط ({contracts.length})</h3>
              {(perms.canFinance || perms.isManager) && (
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/installments" search={{ customer: c.id }}>إدارة العقود</Link>
                </Button>
              )}
            </div>
            {contracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد عقود تقسيط.</p>
            ) : (
              <ul className="divide-y text-sm">
                {contracts.map((ct) => {
                  const inv = invoices.find((i) => i.id === ct.invoice_id);
                  const balance = inv ? invoiceBalance(inv.total, inv.deposit_applied, inv.payments) : 0;
                  const current = ct.installment_schedule.filter((s) => s.version === ct.current_version);
                  const rows = allocateSchedule(current, 0, cairoToday());
                  const next = rows.find((r) => r.remaining > 0);
                  const late = rows.filter((r) => r.state === "overdue").length;
                  return (
                    <li key={ct.id}>
                      <Link
                        to="/installments"
                        search={{ id: ct.id }}
                        className="-mx-2 flex flex-wrap items-center gap-3 rounded-md px-2 py-3 hover:bg-accent/30"
                      >
                        <span className="font-mono text-xs text-lime" dir="ltr">{ct.contract_number}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatNumber(current.length)} قسط
                        </span>
                        {late > 0 && <Badge variant="destructive">{formatNumber(late)} متأخر</Badge>}
                        <span className="mr-auto text-xs">
                          {next ? `القادم ${formatDate(next.due_date)}` : "مكتمل"}
                        </span>
                        <span className={balance > 0 ? "text-xs text-destructive" : "text-xs text-success"}>
                          {balance > 0 ? formatMoney(balance) : "مسدد"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="panel p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">الحجوزات ({reservations.length})</h3>
              {perms.isCrmUser && (
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/reservations" search={{ customer: c.id }}>حجز جديد</Link>
                </Button>
              )}
            </div>
            {reservations.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد حجوزات.</p>
            ) : (
              <ul className="divide-y text-sm">
                {reservations.map((r) => {
                  const variant = r.vehicle_units?.product_variants;
                  const model = variant?.product_models?.name;
                  return (
                    <li key={r.id}>
                      <Link
                        to="/reservations"
                        search={{ id: r.id }}
                        className="-mx-2 flex flex-wrap items-center gap-3 rounded-md px-2 py-3 hover:bg-accent/30"
                      >
                        <span className="font-mono text-xs text-lime" dir="ltr">{r.reservation_number}</span>
                        <Badge variant={r.status === "confirmed" ? "success" : r.status === "draft" ? "warning" : "muted"}>
                          {r.status === "confirmed" ? "مؤكد" : r.status === "draft" ? "بانتظار العربون" : r.status === "expired" ? "منتهي" : "ملغي"}
                        </Badge>
                        <span className="text-xs">
                          {[model, variant?.variant_code].filter(Boolean).join(" — ") || "وحدة"}
                          {r.vehicle_units?.chassis_number && (
                            <span className="mr-2 font-mono text-[11px] text-muted-foreground" dir="ltr">
                              {r.vehicle_units.chassis_number}
                            </span>
                          )}
                        </span>
                        <span className="mr-auto text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
                        <span className="font-medium">{formatMoney(r.agreed_price)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent dir="rtl" className="sm:max-w-xl">
          <DialogHeader><DialogTitle>تعديل بيانات العميل</DialogTitle></DialogHeader>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); update.mutate(new FormData(e.currentTarget)); }}>
            <FormField label="الاسم" className="sm:col-span-2"><Input name="full_name" defaultValue={c.full_name} required /></FormField>
            <FormField label="المدينة"><Input name="city" defaultValue={c.city ?? ""} /></FormField>
            <FormField label="المنطقة"><Input name="area" defaultValue={c.area ?? ""} /></FormField>
            <FormField label="العنوان" className="sm:col-span-2"><Input name="address" defaultValue={c.address ?? ""} /></FormField>
            <FormField label="النوع">
              <NativeSelect name="customer_type" defaultValue={c.customer_type}>
                {Object.entries(CUSTOMER_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </FormField>
            <FormField label="الميزانية"><Input name="estimated_budget" type="number" dir="ltr" defaultValue={c.estimated_budget ?? ""} /></FormField>
            <FormField label="الاهتمامات" className="sm:col-span-2"><Input name="interests" defaultValue={c.interests ?? ""} /></FormField>
            <FormField label="ملاحظات" className="sm:col-span-2"><Textarea name="notes" defaultValue={c.notes ?? ""} /></FormField>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setEditOpen(false)}>إلغاء</Button>
              <Button disabled={update.isPending}>حفظ</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-left">{value || "—"}</span>
    </div>
  );
}
