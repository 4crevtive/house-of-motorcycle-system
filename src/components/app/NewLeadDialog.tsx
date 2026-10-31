import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, UserCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CUSTOMER_TYPES, LEAD_SOURCES, PAYMENT_PREFS, isCrmUser, normalizePhone } from "@/lib/domain";
import { errorMessage, usePermissions, useStaff } from "@/lib/session";
import { useVariants, variantLabel } from "@/lib/queries";
import { FormField, NativeSelect } from "./ui";

export function NewLeadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const perms = usePermissions();
  const { data: staff } = useStaff();
  const { data: variants } = useVariants();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [idemKey, setIdemKey] = useState(() => crypto.randomUUID());
  const [phone, setPhone] = useState("");
  const norm = normalizePhone(phone);

  useEffect(() => {
    if (open) {
      setIdemKey(crypto.randomUUID());
      setPhone("");
    }
  }, [open]);

  const existing = useQuery({
    queryKey: ["phone-lookup", norm],
    enabled: !!norm && norm.length >= 11,
    queryFn: async () => {
      const { data } = await supabase
        .from("customer_contacts")
        .select("customer_id, customers(full_name, customer_code)")
        .eq("normalized_value", norm!)
        .limit(1)
        .maybeSingle();
      return data;
    },
  });

  const crmStaff = useMemo(() => (staff ?? []).filter((s) => s.is_active && isCrmUser(s.roles)), [staff]);

  const mutation = useMutation({
    mutationFn: async (fd: FormData) => {
      const followUp = String(fd.get("follow_up_at") || "");
      const budget = String(fd.get("budget") || "");
      const { data, error } = await supabase.rpc("create_lead", {
        p_full_name: String(fd.get("full_name")),
        p_phone: phone,
        p_source: String(fd.get("source")),
        p_customer_type: String(fd.get("customer_type")),
        p_owner_user_id: String(fd.get("owner") || perms.me!.id),
        p_city: String(fd.get("city") || "") || undefined,
        p_notes: String(fd.get("notes") || "") || undefined,
        p_follow_up_at: followUp ? new Date(followUp).toISOString() : undefined,
        p_interested_variant_id: String(fd.get("variant") || "") || undefined,
        p_budget: budget ? Number(budget) : undefined,
        p_payment_preference: String(fd.get("payment") || "") || undefined,
        p_idempotency_key: idemKey,
      });
      if (error) throw error;
      return data as { lead_id: string; existing_customer: boolean };
    },
    onSuccess: (res) => {
      toast.success(res.existing_customer ? "تم ربط فرصة جديدة بعميل مسجل مسبقًا" : "تم تسجيل العميل وإنشاء متابعة أولى");
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["follow-ups"] });
      onOpenChange(false);
      navigate({ to: "/leads/$id", params: { id: res.lead_id } });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const existingCustomer = existing.data?.customers as { full_name: string; customer_code: string } | null | undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle>تسجيل عميل / فرصة جديدة</DialogTitle>
          <DialogDescription>لو الرقم مسجل قبل كده، الفرصة الجديدة تتربط بنفس ملف العميل بدون تكرار.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate(new FormData(e.currentTarget));
          }}
        >
          <FormField label="رقم العميل *">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} required dir="ltr" placeholder="01xxxxxxxxx" inputMode="tel" />
          </FormField>
          <FormField label="اسم العميل ثلاثي *">
            <Input name="full_name" required defaultValue={existingCustomer?.full_name} key={existingCustomer?.customer_code ?? "new"} />
          </FormField>
          {existingCustomer && (
            <div className="flex items-center gap-2 rounded-lg border border-lime/30 bg-lime/10 px-3 py-2 text-sm text-lime sm:col-span-2">
              <UserCheck className="h-4 w-4" />
              عميل مسجل: {existingCustomer.full_name} ({existingCustomer.customer_code}) — سيتم ربط الفرصة بملفه.
            </div>
          )}
          <FormField label="مصدر التواصل">
            <NativeSelect name="source" defaultValue="whatsapp">
              {Object.entries(LEAD_SOURCES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="نوع العميل">
            <NativeSelect name="customer_type" defaultValue="potential">
              {Object.entries(CUSTOMER_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="المسؤول (المودريتور)">
            <NativeSelect name="owner" defaultValue={perms.me?.id} disabled={!perms.isManager}>
              {crmStaff.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="المدينة / المحافظة">
            <Input name="city" />
          </FormField>
          <FormField label="الموديل المهتم به">
            <NativeSelect name="variant" defaultValue="">
              <option value="">— غير محدد —</option>
              {(variants ?? []).filter((v) => v.is_active).map((v) => (
                <option key={v.id} value={v.id}>{variantLabel(v)}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="طريقة الدفع المفضلة">
            <NativeSelect name="payment" defaultValue="">
              <option value="">— غير محدد —</option>
              {Object.entries(PAYMENT_PREFS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="الميزانية التقريبية (ج.م)">
            <Input name="budget" type="number" min={0} step={100} dir="ltr" />
          </FormField>
          <FormField label="موعد أول متابعة">
            <Input name="follow_up_at" type="datetime-local" dir="ltr" />
          </FormField>
          <FormField label="ملاحظات" className="sm:col-span-2">
            <Textarea name="notes" rows={3} />
          </FormField>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>إلغاء</Button>
            <Button disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />} حفظ العميل
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
