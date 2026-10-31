import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { HandCoins, Loader2, Percent, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, FormField, NativeSelect, PageHeader, StatCard } from "@/components/app/ui";
import { SimpleTable } from "@/components/app/sales-ui";
import { ROLE_LABELS, formatDateTime, formatMoney, formatNumber, type AppRole } from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import { useCashboxes } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/commissions")({
  head: () => ({
    meta: [
      { title: "العمولات — العامرية موتو" },
      { name: "description", content: "عمولات الموظفين المستحقة عند اعتماد البيع، والصرف، وقواعد العمولة بنسخ تاريخية." },
    ],
  }),
  component: CommissionsPage,
});

const COMMISSION_ROLES: AppRole[] = ["sales", "moderator", "sales_manager", "general_manager"];

function CommissionsPage() {
  const perms = usePermissions();
  const staffName = useStaffName();
  const qc = useQueryClient();
  const [payUser, setPayUser] = useState<{ id: string; amount: number } | null>(null);
  const [ruleOpen, setRuleOpen] = useState(false);

  const entries = useQuery({
    queryKey: ["commission-entries"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("commission_entries")
        .select("*, sales_invoices(invoice_number, total)")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return data;
    },
  });
  const payouts = useQuery({
    queryKey: ["commission-payouts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("commission_payouts").select("*, cashboxes(name)").order("paid_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const rules = useQuery({
    queryKey: ["commission-rules"],
    queryFn: async () => {
      const { data, error } = await supabase.from("commission_rules").select("*").order("effective_from", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const byUser = useMemo(() => {
    const m = new Map<string, { earned: number; reversed: number; unpaid: number; paid: number; count: number }>();
    for (const e of entries.data ?? []) {
      const r = m.get(e.user_id) ?? { earned: 0, reversed: 0, unpaid: 0, paid: 0, count: 0 };
      const a = Number(e.amount);
      if (e.entry_type === "earned") {
        r.earned += a;
        r.count += 1;
      } else r.reversed += -a;
      if (e.status === "unpaid") r.unpaid += a;
      else r.paid += a;
      m.set(e.user_id, r);
    }
    return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.unpaid - a.unpaid);
  }, [entries.data]);

  const currentRule = (role: AppRole) => rules.data?.find((r) => r.role === role && new Date(r.effective_from) <= new Date());
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["commission-entries"] });
    qc.invalidateQueries({ queryKey: ["commission-payouts"] });
    qc.invalidateQueries({ queryKey: ["commission-rules"] });
    qc.invalidateQueries({ queryKey: ["cashboxes"] });
  };

  return (
    <div>
      <PageHeader
        title="العمولات"
        description={
          perms.canFinance || perms.isManager
            ? "العمولة تُستحق للموظف الذي أنشأ الفاتورة عند اعتمادها، وتُعكس تلقائيًا عند إلغاء الفاتورة. الصرف منفصل."
            : "عمولاتك المستحقة والمصروفة."
        }
        actions={
          perms.isTopManager && (
            <Button variant="outline" onClick={() => setRuleOpen(true)}>
              <Plus /> نسخة قاعدة جديدة
            </Button>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="مستحق غير مصروف" value={formatMoney(byUser.reduce((s, u) => s + u.unpaid, 0))} tone="warning" icon={HandCoins} />
        <StatCard label="تم صرفه" value={formatMoney(byUser.reduce((s, u) => s + u.paid, 0))} tone="success" />
        <StatCard label="فواتير عليها عمولة" value={formatNumber(byUser.reduce((s, u) => s + u.count, 0))} tone="lime" icon={Percent} />
      </div>

      <Tabs defaultValue="staff" dir="rtl">
        <TabsList>
          <TabsTrigger value="staff">حسب الموظف</TabsTrigger>
          <TabsTrigger value="entries">القيود</TabsTrigger>
          <TabsTrigger value="payouts">الصرف</TabsTrigger>
          <TabsTrigger value="rules">القواعد</TabsTrigger>
        </TabsList>
        <TabsContent value="staff" className="mt-4">
          {entries.isLoading ? (
            <Skeleton className="h-48" />
          ) : byUser.length === 0 ? (
            <EmptyState icon={Percent} title="لا توجد عمولات بعد" text="تظهر العمولات تلقائيًا عند اعتماد فواتير البيع." />
          ) : (
            <SimpleTable headers={["الموظف", "عدد الفواتير", "مستحق", "معكوس", "مصروف", "المتبقي للصرف", ""]}>
              {byUser.map((u) => (
                <tr key={u.id} className="border-t">
                  <td className="p-3">{staffName(u.id)}</td>
                  <td className="p-3">{formatNumber(u.count)}</td>
                  <td className="p-3">{formatMoney(u.earned)}</td>
                  <td className="p-3 text-destructive">{formatMoney(u.reversed)}</td>
                  <td className="p-3">{formatMoney(u.paid)}</td>
                  <td className="p-3 font-medium text-lime">{formatMoney(u.unpaid)}</td>
                  <td className="p-3">
                    {perms.canFinance && u.unpaid > 0 && (
                      <Button size="sm" onClick={() => setPayUser({ id: u.id, amount: u.unpaid })}>
                        <HandCoins /> صرف
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </SimpleTable>
          )}
        </TabsContent>
        <TabsContent value="entries" className="mt-4">
          <SimpleTable headers={["التاريخ", "الموظف", "الفاتورة", "قيمة الفاتورة", "العمولة", "النوع", "الحالة"]}>
            {(entries.data ?? []).map((e) => (
              <tr key={e.id} className="border-t">
                <td className="p-3 text-xs">{formatDateTime(e.created_at)}</td>
                <td className="p-3">{staffName(e.user_id)}</td>
                <td className="p-3 font-mono text-xs" dir="ltr">{e.sales_invoices?.invoice_number}</td>
                <td className="p-3">{formatMoney(e.base_amount)}</td>
                <td className={Number(e.amount) < 0 ? "p-3 text-destructive" : "p-3 font-medium"}>{formatMoney(e.amount)}</td>
                <td className="p-3">{e.entry_type === "earned" ? "استحقاق" : "عكس بسبب إلغاء"}</td>
                <td className="p-3"><Badge variant={e.status === "paid" ? "success" : "warning"}>{e.status === "paid" ? "مصروف" : "غير مصروف"}</Badge></td>
              </tr>
            ))}
          </SimpleTable>
        </TabsContent>
        <TabsContent value="payouts" className="mt-4">
          <SimpleTable headers={["رقم الصرف", "الموظف", "المبلغ", "الخزينة", "التاريخ", "بواسطة"]}>
            {(payouts.data ?? []).map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-3 font-mono text-xs text-lime" dir="ltr">{p.payout_number}</td>
                <td className="p-3">{staffName(p.user_id)}</td>
                <td className="p-3 font-medium">{formatMoney(p.amount)}</td>
                <td className="p-3">{p.cashboxes?.name ?? "—"}</td>
                <td className="p-3 text-xs">{formatDateTime(p.paid_at)}</td>
                <td className="p-3 text-xs">{staffName(p.paid_by)}</td>
              </tr>
            ))}
          </SimpleTable>
        </TabsContent>
        <TabsContent value="rules" className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {COMMISSION_ROLES.map((role) => {
              const r = currentRule(role);
              return (
                <div key={role} className="panel p-4">
                  <div className="text-sm text-muted-foreground">{ROLE_LABELS[role]}</div>
                  <div className="mt-1 font-display text-xl font-bold">
                    {r ? `${Number(r.pct)}%${Number(r.fixed_per_unit) > 0 ? ` + ${formatMoney(r.fixed_per_unit)}/وحدة` : ""}` : "بدون عمولة"}
                  </div>
                  {r && <div className="text-[11px] text-muted-foreground">سارية من {formatDateTime(r.effective_from)}</div>}
                </div>
              );
            })}
          </div>
          <SimpleTable headers={["الدور", "النسبة", "مبلغ ثابت/وحدة", "سارية من", "أضافها"]}>
            {(rules.data ?? []).map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-3">{ROLE_LABELS[r.role as AppRole]}</td>
                <td className="p-3">{Number(r.pct)}%</td>
                <td className="p-3">{formatMoney(r.fixed_per_unit)}</td>
                <td className="p-3 text-xs">{formatDateTime(r.effective_from)}</td>
                <td className="p-3 text-xs">{staffName(r.created_by)}</td>
              </tr>
            ))}
          </SimpleTable>
        </TabsContent>
      </Tabs>

      {payUser && <PayDialog user={payUser} onClose={() => setPayUser(null)} invalidate={invalidate} />}
      {ruleOpen && <RuleDialog onClose={() => setRuleOpen(false)} invalidate={invalidate} />}
    </div>
  );
}

function PayDialog({ user, onClose, invalidate }: { user: { id: string; amount: number }; onClose: () => void; invalidate: () => void }) {
  const staffName = useStaffName();
  const boxes = useCashboxes();
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { error } = await supabase.rpc("pay_commissions", { p_user_id: user.id, p_cashbox_id: String(fd.get("box")), p_notes: String(fd.get("notes") || "") });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم صرف العمولات");
      invalidate();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>صرف عمولات {staffName(user.id)}</DialogTitle>
          <DialogDescription>يُصرف كامل المستحق {formatMoney(user.amount)} ويُخصم من الخزينة المختارة.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(new FormData(e.currentTarget)); }}>
          <FormField label="الخزينة">
            <NativeSelect name="box" required>
              {(boxes.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>{b.name} — {formatMoney(b.balance)}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="ملاحظات">
            <Textarea name="notes" rows={2} />
          </FormField>
          <Button disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />} تأكيد الصرف</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RuleDialog({ onClose, invalidate }: { onClose: () => void; invalidate: () => void }) {
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase.from("commission_rules").insert({
        role: String(fd.get("role")) as AppRole,
        pct: Number(fd.get("pct") || 0),
        fixed_per_unit: Number(fd.get("fixed") || 0),
        effective_from: new Date(String(fd.get("from"))).toISOString(),
        created_by: auth.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت إضافة نسخة القاعدة — القديمة محفوظة");
      invalidate();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>نسخة جديدة من قاعدة العمولة</DialogTitle>
          <DialogDescription>القاعدة الجديدة تُطبق على الفواتير المعتمدة بعد تاريخ السريان فقط.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(new FormData(e.currentTarget)); }}>
          <FormField label="الدور">
            <NativeSelect name="role">
              {COMMISSION_ROLES.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </NativeSelect>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="نسبة من الفاتورة %">
              <Input name="pct" type="number" min={0} max={100} step="0.1" defaultValue={0} dir="ltr" />
            </FormField>
            <FormField label="مبلغ ثابت لكل وحدة">
              <Input name="fixed" type="number" min={0} defaultValue={0} dir="ltr" />
            </FormField>
          </div>
          <FormField label="سارية من">
            <Input name="from" type="datetime-local" defaultValue={now.toISOString().slice(0, 16)} required dir="ltr" />
          </FormField>
          <Button disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />} حفظ</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
