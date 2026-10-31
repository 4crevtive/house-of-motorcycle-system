import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEAD_STAGES } from "@/lib/domain";
import { errorMessage } from "@/lib/session";
import { useLostReasons } from "@/lib/queries";
import { FormField, NativeSelect } from "./ui";

export function useStageMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; stage: string; lost_reason_id?: string | null | undefined; sale_value?: number | null | undefined }) => {
      const patch: { stage: string; lost_reason_id?: string | null; sale_value?: number | null } = { stage: v.stage };
      if (v.stage === "lost") patch.lost_reason_id = v.lost_reason_id ?? null;
      if (v.stage === "won") patch.sale_value = v.sale_value ?? null;
      const { error } = await supabase.from("leads").update(patch).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم تحديث المرحلة");
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["lead"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["follow-ups"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

export function StageChanger({ leadId, stage, disabled }: { leadId: string; stage: string; disabled?: boolean }) {
  const m = useStageMutation();
  const { data: reasons } = useLostReasons();
  const [pending, setPending] = useState<"won" | "lost" | null>(null);
  const [reason, setReason] = useState("");
  const [value, setValue] = useState("");

  return (
    <>
      <NativeSelect
        value={stage}
        disabled={disabled || m.isPending}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const s = e.target.value;
          if (s === "won" || s === "lost") setPending(s);
          else m.mutate({ id: leadId, stage: s });
        }}
        className="h-8 w-auto text-xs"
        aria-label="تغيير المرحلة"
      >
        {LEAD_STAGES.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </NativeSelect>
      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent dir="rtl" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{pending === "won" ? "تسجيل البيع" : "إغلاق الفرصة"}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              m.mutate(
                {
                  id: leadId,
                  stage: pending!,
                  lost_reason_id: reason || null,
                  sale_value: value ? Number(value) : null,
                },
                { onSuccess: () => setPending(null) },
              );
            }}
          >
            {pending === "lost" ? (
              <FormField label="سبب الإغلاق *">
                <NativeSelect required value={reason} onChange={(e) => setReason(e.target.value)}>
                  <option value="">— اختر —</option>
                  {(reasons ?? []).map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField label="قيمة البيع (ج.م)">
                <Input type="number" min={0} dir="ltr" value={value} onChange={(e) => setValue(e.target.value)} />
                <p className="text-xs text-muted-foreground">
                  تسجيل مبدئي حتى تفعيل موديول الفواتير؛ الفاتورة المعتمدة ستصبح مرجع البيع.
                </p>
              </FormField>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setPending(null)}>إلغاء</Button>
              <Button disabled={m.isPending}>تأكيد</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
