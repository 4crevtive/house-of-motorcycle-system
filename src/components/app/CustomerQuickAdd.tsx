import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, NativeSelect } from "@/components/app/ui";
import { CUSTOMER_TYPES, normalizePhone } from "@/lib/domain";
import { errorMessage } from "@/lib/session";

export type QuickCustomer = { id: string; full_name: string; customer_code: string };

type RpcError = { code?: string; message?: string };

/** PostgREST returns PGRST202 when a function is not deployed yet. */
function isMissingRpc(error: RpcError) {
  return (
    error.code === "PGRST202" ||
    /could not find the function|schema cache/i.test(error.message ?? "")
  );
}

/**
 * Creates a customer (and primary mobile) without a sales lead.
 * Uses the `create_customer` SQL command when the 0005 migration is applied,
 * and falls back to plain inserts (same RLS rules) on older databases.
 */
async function quickCreateCustomer(input: {
  fullName: string;
  phone: string;
  city?: string;
  type?: string;
  notes?: string;
}): Promise<{ customer: QuickCustomer; existing: boolean }> {
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const type = input.type || "potential";

  const { data, error } = await supabase.rpc("create_customer", {
    p_full_name: fullName,
    p_phone: phone,
    p_city: input.city ?? "",
    p_customer_type: type,
    p_notes: input.notes ?? "",
  });
  if (!error) {
    const r = data as unknown as {
      customer_id: string;
      customer_code: string;
      existing: boolean;
    };
    return {
      customer: { id: r.customer_id, full_name: fullName, customer_code: r.customer_code },
      existing: !!r.existing,
    };
  }
  if (!isMissingRpc(error)) throw error;

  const norm = normalizePhone(phone);
  if (!norm || norm.length < 8) throw new Error("رقم الهاتف غير صحيح");

  const { data: dupRows, error: dupError } = await supabase
    .from("customer_contacts")
    .select("customers(id, full_name, customer_code, archived_at)")
    .eq("normalized_value", norm)
    .limit(5);
  if (dupError) throw dupError;
  const rows = (dupRows ?? []) as unknown as {
    customers: {
      id: string;
      full_name: string;
      customer_code: string;
      archived_at: string | null;
    } | null;
  }[];
  const dup = rows.find((r) => r.customers && !r.customers.archived_at)?.customers;
  if (dup) {
    return {
      customer: { id: dup.id, full_name: dup.full_name, customer_code: dup.customer_code },
      existing: true,
    };
  }

  const { data: created, error: insertError } = await supabase
    .from("customers")
    .insert({
      full_name: fullName,
      city: input.city?.trim() || null,
      customer_type: type,
      notes: input.notes?.trim() || null,
    })
    .select("id, full_name, customer_code")
    .single();
  if (insertError) throw insertError;

  const { error: contactError } = await supabase.from("customer_contacts").insert({
    customer_id: created.id,
    contact_type: "mobile",
    contact_value: phone,
    is_primary: true,
  });
  if (contactError) throw contactError;

  return { customer: created, existing: false };
}

/** Compact add-customer dialog used from sales, reservations and the customers list. */
export function CustomerQuickAdd({
  open,
  onOpenChange,
  onCreated,
  defaultType = "potential",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (customer: QuickCustomer) => void;
  defaultType?: string;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", phone: "", city: "", type: defaultType, notes: "" });

  const m = useMutation({
    mutationFn: () =>
      quickCreateCustomer({
        fullName: form.name,
        phone: form.phone,
        city: form.city,
        type: form.type,
        notes: form.notes,
      }),
    onSuccess: ({ customer, existing }) => {
      toast.success(
        existing
          ? `العميل مسجل بالفعل (${customer.customer_code}) — تم اختياره`
          : `تمت إضافة العميل ${customer.full_name} (${customer.customer_code})`,
      );
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-options"] });
      onCreated?.(customer);
      setForm({ name: "", phone: "", city: "", type: defaultType, notes: "" });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const valid = form.name.trim().length > 1 && (normalizePhone(form.phone)?.length ?? 0) >= 8;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onOpenChange(false)}>
      <DialogContent dir="rtl" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-brand-light" /> عميل جديد
          </DialogTitle>
          <DialogDescription>
            الاسم والموبايل فقط تكفي لبدء البيع. لو الرقم مسجل قبل كده هنفتح ملف العميل الموجود.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !m.isPending) m.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="اسم العميل *">
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="الاسم بالكامل"
                autoFocus
                required
              />
            </FormField>
            <FormField label="رقم الموبايل *">
              <Input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="01xxxxxxxxx"
                inputMode="tel"
                dir="ltr"
                required
              />
            </FormField>
            <FormField label="المدينة">
              <Input
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                placeholder="اختياري"
              />
            </FormField>
            <FormField label="نوع العميل">
              <NativeSelect
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                {Object.entries(CUSTOMER_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField label="ملاحظات">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              rows={2}
              placeholder="اختياري — موديل مهتم بيه أو أي تفاصيل"
            />
          </FormField>
          <Button disabled={!valid || m.isPending}>
            {m.isPending && <Loader2 className="animate-spin" />} إضافة العميل
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
