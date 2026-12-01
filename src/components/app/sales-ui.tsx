import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField, NativeSelect } from "@/components/app/ui";
import {
  type BadgeTone,
  INVOICE_STATUSES,
  DELIVERY_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  RESERVATION_STATUSES,
  formatDateTime,
  formatMoney,
  normalizePhone,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import { useCustomerOptions } from "@/lib/queries";
import { CustomerQuickAdd } from "@/components/app/CustomerQuickAdd";

function StatusBadge({ map, status }: { map: Record<string, { label: string; tone: BadgeTone }>; status: string }) {
  const m = map[status] ?? { label: status, tone: "muted" as const };
  return <Badge variant={m.tone}>{m.label}</Badge>;
}
export const ReservationStatusBadge = ({ status }: { status: string }) => <StatusBadge map={RESERVATION_STATUSES} status={status} />;
export const InvoiceStatusBadge = ({ status }: { status: string }) => <StatusBadge map={INVOICE_STATUSES} status={status} />;
export const DeliveryStatusBadge = ({ status }: { status: string }) => <StatusBadge map={DELIVERY_STATUSES} status={status} />;
export const PaymentStatusBadge = ({ status }: { status: string }) => <StatusBadge map={PAYMENT_STATUSES} status={status} />;

/** Search customers by name, code or phone and pick one. */
export function CustomerPicker({
  value,
  onChange,
  allowCreate = true,
}: {
  value: string;
  onChange: (id: string) => void;
  allowCreate?: boolean;
}) {
  const perms = usePermissions();
  const { data, isLoading } = useCustomerOptions();
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const options = useMemo(() => {
    const all = data ?? [];
    const t = q.trim();
    if (!t) return all.slice(0, 50);
    const norm = normalizePhone(t);
    return all
      .filter(
        (c) =>
          c.id === value ||
          c.full_name.includes(t) ||
          c.customer_code.toUpperCase().includes(t.toUpperCase()) ||
          (norm && norm.length >= 4 && c.customer_contacts.some((cc) => (cc.normalized_value ?? "").includes(norm))),
      )
      .slice(0, 50);
  }, [data, q, value]);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          placeholder="ابحث بالاسم أو الموبايل أو كود العميل"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          dir="auto"
          className="flex-1"
        />
        {allowCreate && perms.isCrmUser && (
          <Button
            type="button"
            variant="secondary"
            className="shrink-0"
            onClick={() => setAddOpen(true)}
          >
            <UserPlus /> جديد
          </Button>
        )}
      </div>
      <NativeSelect value={value} onChange={(e) => onChange(e.target.value)} required disabled={isLoading}>
        <option value="">{isLoading ? "جاري التحميل…" : options.length ? "— اختر العميل —" : "لا توجد نتائج"}</option>
        {options.map((c) => {
          const phone = c.customer_contacts.find((cc) => cc.is_primary)?.contact_value ?? c.customer_contacts[0]?.contact_value;
          return (
            <option key={c.id} value={c.id}>
              {c.full_name} — {c.customer_code}
              {phone ? ` — ${phone}` : ""}
            </option>
          );
        })}
      </NativeSelect>
      <CustomerQuickAdd
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(c) => {
          setQ(c.full_name);
          onChange(c.id);
        }}
      />
    </div>
  );
}

export type PaymentRow = {
  id: string;
  receipt_number: string;
  amount: number;
  method: string;
  reference: string | null;
  status: string;
  received_at: string;
  received_by: string | null;
  void_reason: string | null;
};

/** Receipts table with verify / void actions for accountants and top management. */
export function PaymentsTable({ payments, invalidate }: { payments: PaymentRow[]; invalidate: () => void }) {
  const perms = usePermissions();
  const staffName = useStaffName();
  const [voiding, setVoiding] = useState<string | null>(null);
  const verify = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("verify_payment", { p_payment_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت مراجعة الإيصال");
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (payments.length === 0) return <p className="text-sm text-muted-foreground">لا توجد إيصالات بعد.</p>;
  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-surface-2/50 text-muted-foreground">
            <tr className="text-right">
              <th className="p-2 font-medium">الإيصال</th>
              <th className="p-2 font-medium">المبلغ</th>
              <th className="p-2 font-medium">الطريقة</th>
              <th className="p-2 font-medium">الحالة</th>
              <th className="p-2 font-medium">بواسطة</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {[...payments]
              .sort((a, b) => a.received_at.localeCompare(b.received_at))
              .map((p) => (
                <tr key={p.id} className="border-t align-top">
                  <td className="p-2">
                    <div className="font-mono text-xs text-lime" dir="ltr">{p.receipt_number}</div>
                    <div className="text-[11px] text-muted-foreground">{formatDateTime(p.received_at)}</div>
                  </td>
                  <td className="p-2 font-medium">{formatMoney(p.amount)}</td>
                  <td className="p-2">
                    {PAYMENT_METHODS[p.method] ?? p.method}
                    {p.reference && <div className="text-[11px] text-muted-foreground" dir="ltr">{p.reference}</div>}
                  </td>
                  <td className="p-2">
                    <PaymentStatusBadge status={p.status} />
                    {p.void_reason && <div className="mt-1 text-[11px] text-muted-foreground">{p.void_reason}</div>}
                  </td>
                  <td className="p-2 text-xs">{staffName(p.received_by)}</td>
                  <td className="p-2">
                    {perms.canVerifyPayments && p.status !== "void" && (
                      <div className="flex gap-1">
                        {p.status === "pending_verification" && (
                          <Button size="sm" variant="outline" onClick={() => verify.mutate(p.id)} disabled={verify.isPending}>
                            <CheckCircle2 /> مراجعة
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setVoiding(p.id)} title="إلغاء الإيصال">
                          <Ban />
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <ReasonDialog
        open={!!voiding}
        onOpenChange={(o) => !o && setVoiding(null)}
        title="إلغاء إيصال"
        description="الإيصال الملغى يبقى في السجل ولا يُحسب في التحصيل."
        confirmLabel="إلغاء الإيصال"
        onConfirm={async (reason) => {
          const { error } = await supabase.rpc("void_payment", { p_payment_id: voiding as string, p_reason: reason });
          if (error) throw error;
          toast.success("تم إلغاء الإيصال");
          invalidate();
        }}
      />
    </>
  );
}

/** Record a deposit (reservation) or a collection (invoice). */
export function PaymentDialog({
  open,
  onOpenChange,
  target,
  suggested,
  invalidate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  target: { reservationId?: string; invoiceId?: string; title: string };
  suggested?: number | undefined;
  invalidate: () => void;
}) {
  const perms = usePermissions();
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { error } = await supabase.rpc("record_payment", {
        p_reservation_id: (target.reservationId ?? null) as string,
        p_invoice_id: (target.invoiceId ?? null) as string,
        p_amount: Number(fd.get("amount")),
        p_method: String(fd.get("method")),
        p_reference: String(fd.get("reference") || ""),
        p_notes: String(fd.get("notes") || ""),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(perms.canVerifyPayments ? "تم تسجيل الإيصال ومراجعته" : "تم تسجيل الإيصال — بانتظار مراجعة المحاسب");
      invalidate();
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{target.title}</DialogTitle>
          <DialogDescription>
            {perms.canVerifyPayments
              ? "الإيصال يُسجَّل مراجَعًا مباشرة لأنك من الحسابات أو الإدارة."
              : "الإيصال يحتاج مراجعة المحاسب أو الإدارة قبل احتسابه."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(new FormData(e.currentTarget));
          }}
        >
          <FormField label="المبلغ (ج.م) *">
            <Input name="amount" type="number" min={1} step="1" required defaultValue={suggested && suggested > 0 ? suggested : undefined} dir="ltr" />
          </FormField>
          <FormField label="طريقة الدفع">
            <NativeSelect name="method" defaultValue="cash">
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="رقم مرجعي (تحويل / عملية)">
            <Input name="reference" dir="ltr" />
          </FormField>
          <FormField label="ملاحظات">
            <Textarea name="notes" rows={2} />
          </FormField>
          <Button disabled={m.isPending}>
            {m.isPending && <Loader2 className="animate-spin" />} تسجيل الإيصال
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setReason("");
        onOpenChange(o);
      }}
    >
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await onConfirm(reason);
              setReason("");
              onOpenChange(false);
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <FormField label="السبب *">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} required rows={3} />
          </FormField>
          <Button variant="destructive" disabled={busy || !reason.trim()}>
            {busy && <Loader2 className="animate-spin" />} {confirmLabel}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/60 py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-left font-medium">{children}</span>
    </div>
  );
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SimpleTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-surface-2/50 text-muted-foreground">
          <tr className="text-right">
            {headers.map((h) => (
              <th key={h} className="p-3 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
