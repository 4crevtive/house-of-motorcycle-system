import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Pencil, Phone, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FollowUpBadge, FormField, NativeSelect, PageHeader, StageBadge } from "@/components/app/ui";
import { CUSTOMER_TYPES, LEAD_SOURCES, formatDate, formatDateTime, formatMoney, normalizePhone } from "@/lib/domain";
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

  return (
    <div>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowRight className="h-4 w-4" /> العملاء
      </Link>
      <PageHeader
        title={c.full_name}
        description={
          <span className="flex items-center gap-2">
            <span className="font-mono text-xs">{c.customer_code}</span>
            <Badge variant={c.customer_type === "regular" ? "lime" : "muted"}>{CUSTOMER_TYPES[c.customer_type]}</Badge>
            {won.length > 0 && <Badge variant="success">عميل عائد — {won.length} عملية شراء</Badge>}
          </span>
        }
        actions={perms.isCrmUser && <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil /> تعديل</Button>}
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
          <section className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
            الحجوزات والفواتير وعقود التقسيط والأوراق ستظهر هنا تلقائيًا عند تفعيل موديولات المبيعات والتقسيط.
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
