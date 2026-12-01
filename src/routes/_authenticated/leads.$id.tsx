import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, CalendarPlus, Check, MessageSquarePlus, Phone, Repeat, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FollowUpBadge, FormField, NativeSelect, PageHeader, StageBadge } from "@/components/app/ui";
import { StageChanger } from "@/components/app/StageChanger";
import {
  ACTIVITY_TYPES,
  CUSTOMER_TYPES,
  LEAD_SOURCES,
  PAYMENT_PREFS,
  PRIORITIES,
  formatDateTime,
  formatMoney,
  isCrmUser,
  stageMeta,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaff, useStaffName } from "@/lib/session";
import { variantLabel } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/leads/$id")({
  head: () => ({ meta: brandPageMeta("تفاصيل الفرصة", "بيانات الفرصة والمتابعات وتغييرات المرحلة.") }),
  component: LeadDetail,
});

function LeadDetail() {
  const { id } = Route.useParams();
  const perms = usePermissions();
  const staffName = useStaffName();
  const qc = useQueryClient();

  const lead = useQuery({
    queryKey: ["lead", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("*, customers(*, customer_contacts(*)), product_variants(variant_code, color, product_models(name, brands(name))), lead_lost_reasons(name)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const timeline = useQuery({
    queryKey: ["lead", id, "timeline"],
    queryFn: async () => {
      const [acts, fus, assigns] = await Promise.all([
        supabase.from("lead_activities").select("*").eq("lead_id", id).order("occurred_at", { ascending: false }),
        supabase.from("follow_ups").select("*").eq("lead_id", id).order("due_at", { ascending: false }),
        supabase.from("lead_assignments").select("*").eq("lead_id", id).order("started_at", { ascending: false }),
      ]);
      return { activities: acts.data ?? [], followUps: fus.data ?? [], assignments: assigns.data ?? [] };
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["lead", id] });
    qc.invalidateQueries({ queryKey: ["follow-ups"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["leads"] });
  };

  const addActivity = useMutation({
    mutationFn: async (v: { type: string; description: string }) => {
      const { error } = await supabase.from("lead_activities").insert({
        lead_id: id,
        activity_type: v.type,
        description: v.description,
        actor_user_id: perms.me!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم تسجيل النشاط"); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const addFollowUp = useMutation({
    mutationFn: async (v: { due_at: string; notes: string }) => {
      const { error } = await supabase.from("follow_ups").insert({
        lead_id: id,
        customer_id: lead.data!.customer_id,
        assigned_to: lead.data!.owner_user_id,
        due_at: new Date(v.due_at).toISOString(),
        notes: v.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تمت جدولة المتابعة"); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const setFollowUp = useMutation({
    mutationFn: async (v: { id: string; status: "done" | "cancelled"; outcome?: string | undefined }) => {
      const { error } = await supabase.from("follow_ups").update({ status: v.status, outcome: v.outcome ?? null }).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (lead.isLoading) return <Skeleton className="h-96" />;
  const l = lead.data;
  if (!l) return <p className="text-muted-foreground">الفرصة غير موجودة أو ليس لديك صلاحية لعرضها.</p>;

  const canEdit = perms.isManager || (perms.isCrmUser && l.owner_user_id === perms.me?.id);
  const c = l.customers;
  const pendingFus = (timeline.data?.followUps ?? []).filter((f) => f.status === "pending");

  return (
    <div>
      <Link to="/leads" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowRight className="h-4 w-4" /> الفرص
      </Link>
      <PageHeader
        title={c?.full_name ?? ""}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs">{l.lead_number}</span>
            <StageBadge stage={l.stage} />
            <Badge variant="muted">{LEAD_SOURCES[l.source]}</Badge>
            <span>المسؤول: {staffName(l.owner_user_id)}</span>
          </span>
        }
        actions={
          <>
            {c && (
              <Button variant="outline" asChild>
                <Link to="/customers/$id" params={{ id: c.id }}>ملف العميل 360</Link>
              </Button>
            )}
            {canEdit && <ReassignButton leadId={l.id} currentOwner={l.owner_user_id} onDone={refresh} />}
            <StageChanger leadId={l.id} stage={l.stage} disabled={!canEdit} />
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {canEdit && l.stage !== "won" && l.stage !== "lost" && (
            <section className="panel grid gap-4 p-5 md:grid-cols-2">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  addActivity.mutate({ type: String(fd.get("type")), description: String(fd.get("description")) }, { onSuccess: () => (e.target as HTMLFormElement).reset() });
                }}
              >
                <h3 className="flex items-center gap-2 font-semibold"><MessageSquarePlus className="h-4 w-4 text-lime" /> تسجيل تواصل</h3>
                <NativeSelect name="type" defaultValue="call">
                  {["call", "whatsapp", "messenger", "visit", "note"].map((t) => <option key={t} value={t}>{ACTIVITY_TYPES[t]}</option>)}
                </NativeSelect>
                <Textarea name="description" rows={2} required placeholder="ماذا حدث؟" />
                <Button size="sm" disabled={addActivity.isPending}>حفظ</Button>
              </form>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  addFollowUp.mutate({ due_at: String(fd.get("due_at")), notes: String(fd.get("notes")) }, { onSuccess: () => (e.target as HTMLFormElement).reset() });
                }}
              >
                <h3 className="flex items-center gap-2 font-semibold"><CalendarPlus className="h-4 w-4 text-lime" /> متابعة قادمة</h3>
                <Input name="due_at" type="datetime-local" required dir="ltr" />
                <Input name="notes" placeholder="الغرض من المتابعة" />
                <Button size="sm" disabled={addFollowUp.isPending}>جدولة</Button>
              </form>
            </section>
          )}

          <section className="panel p-5">
            <h3 className="mb-4 font-semibold">المتابعات</h3>
            {(timeline.data?.followUps ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد متابعات.</p>
            ) : (
              <ul className="divide-y">
                {timeline.data!.followUps.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-3 py-3">
                    <FollowUpBadge dueAt={f.due_at} status={f.status} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm">{f.notes || "متابعة"}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateTime(f.due_at)} • {staffName(f.assigned_to)}
                        {f.outcome && <> • النتيجة: {f.outcome}</>}
                      </div>
                    </div>
                    {f.status === "pending" && (canEdit || f.assigned_to === perms.me?.id) && (
                      <div className="flex gap-1">
                        <Button size="sm" variant="secondary" onClick={() => {
                          const outcome = window.prompt("نتيجة المتابعة (اختياري)") ?? undefined;
                          setFollowUp.mutate({ id: f.id, status: "done", outcome });
                        }}>
                          <Check /> تمت
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="إلغاء" onClick={() => setFollowUp.mutate({ id: f.id, status: "cancelled" })}>
                          <X />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel p-5">
            <h3 className="mb-4 font-semibold">سجل النشاط</h3>
            <ol className="relative space-y-4 border-r pr-5">
              {(timeline.data?.activities ?? []).map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute -right-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-lime" />
                  <div className="text-sm">
                    <span className="font-medium">{ACTIVITY_TYPES[a.activity_type] ?? a.activity_type}</span>
                    {a.activity_type === "stage_change" && a.description ? (
                      <span className="text-muted-foreground"> — {a.description.split(" → ").map((s) => stageMeta(s).label).join(" ← ")}</span>
                    ) : (
                      a.description && <span className="text-muted-foreground"> — {a.description}</span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{formatDateTime(a.occurred_at)} • {staffName(a.actor_user_id)}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="panel space-y-3 p-5 text-sm">
            <h3 className="font-semibold">بيانات العميل</h3>
            {(c?.customer_contacts ?? []).map((cc) => (
              <a key={cc.id} href={`tel:${cc.contact_value}`} className="flex items-center gap-2 text-lime hover:underline">
                <Phone className="h-4 w-4" /> <span className="ltr-nums">{cc.contact_value}</span>
              </a>
            ))}
            <Info label="النوع" value={CUSTOMER_TYPES[c?.customer_type ?? ""]} />
            <Info label="المدينة" value={c?.city} />
            <Info label="الموديل المهتم به" value={l.product_variants ? variantLabel(l.product_variants) : null} />
            <Info label="الميزانية" value={l.estimated_budget ? formatMoney(l.estimated_budget) : null} />
            <Info label="طريقة الدفع" value={l.payment_preference ? PAYMENT_PREFS[l.payment_preference] : null} />
            <Info label="الأولوية" value={PRIORITIES[l.priority]} />
            {l.stage === "won" && <Info label="قيمة البيع" value={formatMoney(l.sale_value)} />}
            {l.stage === "lost" && <Info label="سبب الإغلاق" value={l.lead_lost_reasons?.name} />}
            <Info label="ملاحظات" value={l.interest_notes} />
            <Info label="تاريخ الدخول" value={formatDateTime(l.created_at)} />
            <Info label="أول تواصل" value={formatDateTime(l.first_contact_at)} />
          </section>
          <section className="panel p-5 text-sm">
            <h3 className="mb-3 font-semibold">سجل الإسناد</h3>
            <ul className="space-y-3">
              {(timeline.data?.assignments ?? []).map((a) => (
                <li key={a.id}>
                  <div className="font-medium">{staffName(a.assigned_to)} {!a.ended_at && <Badge variant="lime" className="mr-1">حالي</Badge>}</div>
                  <div className="text-xs text-muted-foreground">{formatDateTime(a.started_at)} — {a.reason}</div>
                </li>
              ))}
            </ul>
          </section>
          {pendingFus.length === 0 && l.stage !== "won" && l.stage !== "lost" && (
            <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
              لا توجد متابعة قادمة لهذه الفرصة — جدول متابعة حتى لا تضيع.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-left">{value || "—"}</span>
    </div>
  );
}

function ReassignButton({ leadId, currentOwner, onDone }: { leadId: string; currentOwner: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const { data: staff } = useStaff();
  const m = useMutation({
    mutationFn: async (v: { owner: string; reason: string }) => {
      const { error } = await supabase.rpc("assign_lead", { p_lead_id: leadId, p_new_owner: v.owner, p_reason: v.reason });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم تحويل العميل"); setOpen(false); onDone(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><Repeat /> تحويل</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          <DialogHeader><DialogTitle>تحويل العميل لموظف آخر</DialogTitle></DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              m.mutate({ owner: String(fd.get("owner")), reason: String(fd.get("reason")) });
            }}
          >
            <FormField label="الموظف الجديد">
              <NativeSelect name="owner" required defaultValue="">
                <option value="">— اختر —</option>
                {(staff ?? []).filter((s) => s.is_active && s.id !== currentOwner && isCrmUser(s.roles)).map((s) => (
                  <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="سبب التحويل *">
              <Input name="reason" required />
            </FormField>
            <p className="text-xs text-muted-foreground">التاريخ السابق يبقى محفوظًا، والمتابعات المفتوحة تنتقل للموظف الجديد.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>إلغاء</Button>
              <Button disabled={m.isPending}>تحويل</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
