import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { BadgeCheck, Loader2, PackagePlus, Plus, ShoppingCart, Trash2, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState, FormField, NativeSelect, PageHeader, StatCard } from "@/components/app/ui";
import { ReasonDialog, Row, SimpleTable } from "@/components/app/sales-ui";
import { PO_STATUSES, formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import { useLocations, useSuppliers, useVariants, variantLabel } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/purchases")({
  validateSearch: z.object({ id: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "المشتريات — العامرية موتو" },
      { name: "description", content: "أوامر الشراء من الموردين، الاعتماد، والاستلام الجزئي بالشاسيه." },
    ],
  }),
  component: PurchasesPage,
});

function usePOs() {
  return useQuery({
    queryKey: ["purchase-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_orders")
        .select("*, suppliers(name), purchase_order_lines(*, product_variants(variant_code, color, product_models(name, brands(name))))")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((po) => ({
        ...po,
        total: po.purchase_order_lines.reduce((s, l) => s + l.quantity * Number(l.unit_cost), 0),
        qty: po.purchase_order_lines.reduce((s, l) => s + l.quantity, 0),
        received: po.purchase_order_lines.reduce((s, l) => s + l.received_qty, 0),
      }));
    },
  });
}
type PO = NonNullable<ReturnType<typeof usePOs>["data"]>[number];

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["purchase-orders"] });
    qc.invalidateQueries({ queryKey: ["units"] });
    qc.invalidateQueries({ queryKey: ["unit-costs"] });
  };
}

function PurchasesPage() {
  const perms = usePermissions();
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: "/purchases" });
  const pos = usePOs();
  const [newOpen, setNewOpen] = useState(false);
  const all = pos.data ?? [];

  if (!perms.canManageInventory && !perms.canSeeCost) return <EmptyState icon={ShoppingCart} title="للمخزون والإدارة والحسابات فقط" />;

  const open = all.filter((p) => p.status === "approved" || p.status === "partially_received");
  return (
    <div>
      <PageHeader
        title="المشتريات"
        description="أمر الشراء يبدأ مسودة، يعتمده المالك أو المدير العام، ثم تُستلم الوحدات بالشاسيه وتدخل الفحص بتكلفتها تلقائيًا."
        actions={
          perms.canManageInventory && (
            <Button onClick={() => setNewOpen(true)}>
              <Plus /> أمر شراء جديد
            </Button>
          )
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="بانتظار الاعتماد" value={formatNumber(all.filter((p) => p.status === "draft").length)} tone="warning" />
        <StatCard label="أوامر مفتوحة للاستلام" value={formatNumber(open.length)} tone="lime" icon={ShoppingCart} />
        <StatCard label="وحدات متبقية للاستلام" value={formatNumber(open.reduce((s, p) => s + p.qty - p.received, 0))} />
        <StatCard label="قيمة الأوامر المفتوحة" value={formatMoney(open.reduce((s, p) => s + p.total, 0))} />
      </div>

      {pos.isLoading ? (
        <Skeleton className="h-64" />
      ) : all.length === 0 ? (
        <EmptyState icon={ShoppingCart} title="لا توجد أوامر شراء" text="أضف الموردين والموديلات أولًا ثم أنشئ أمر شراء." />
      ) : (
        <SimpleTable headers={["الأمر", "المورد", "الكمية", "المستلم", "الإجمالي", "الحالة", "متوقع"]}>
          {all.map((p) => (
            <tr key={p.id} className="cursor-pointer border-t hover:bg-accent/20" onClick={() => navigate({ search: { id: p.id } })}>
              <td className="p-3 font-mono text-xs text-lime" dir="ltr">{p.po_number}</td>
              <td className="p-3">{p.suppliers?.name}</td>
              <td className="p-3">{formatNumber(p.qty)}</td>
              <td className="p-3">{formatNumber(p.received)}</td>
              <td className="p-3">{formatMoney(p.total)}</td>
              <td className="p-3"><Badge variant={PO_STATUSES[p.status]?.tone ?? "muted"}>{PO_STATUSES[p.status]?.label}</Badge></td>
              <td className="p-3 text-xs">{formatDate(p.expected_at)}</td>
            </tr>
          ))}
        </SimpleTable>
      )}

      {newOpen && <NewPODialog onClose={() => setNewOpen(false)} onCreated={(pid) => navigate({ search: { id: pid } })} />}
      <POSheet po={all.find((p) => p.id === id)} onClose={() => navigate({ search: {} })} />
    </div>
  );
}

type Line = { variantId: string; qty: string; cost: string };

function NewPODialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { data: suppliers } = useSuppliers();
  const { data: variants } = useVariants();
  const invalidate = useInvalidate();
  const [lines, setLines] = useState<Line[]>([{ variantId: "", qty: "1", cost: "" }]);
  const total = lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.cost || 0), 0);
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const valid = lines.filter((l) => l.variantId);
      const { data, error } = await supabase.rpc("create_purchase_order", {
        p_supplier_id: String(fd.get("supplier")),
        p_expected_at: (String(fd.get("expected") || "") || null) as string,
        p_notes: String(fd.get("notes") || ""),
        p_variant_ids: valid.map((l) => l.variantId),
        p_quantities: valid.map((l) => Number(l.qty)),
        p_costs: valid.map((l) => Number(l.cost)),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (pid) => {
      toast.success("تم إنشاء أمر الشراء — بانتظار الاعتماد");
      invalidate();
      onClose();
      if (pid) onCreated(pid);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>أمر شراء جديد</DialogTitle>
          <DialogDescription>التكلفة هنا تظهر فقط للمخزون والإدارة والحسابات.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(new FormData(e.currentTarget)); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="المورد *">
              <NativeSelect name="supplier" required defaultValue="">
                <option value="">— اختر —</option>
                {(suppliers ?? []).filter((s) => s.is_active).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="تاريخ الوصول المتوقع">
              <Input name="expected" type="date" dir="ltr" />
            </FormField>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-medium">الأصناف</div>
            {lines.map((l, idx) => (
              <div key={idx} className="grid items-end gap-2 sm:grid-cols-[1fr_6rem_9rem_auto]">
                <NativeSelect value={l.variantId} required onChange={(e) => setLines((ls) => ls.map((x, i) => (i === idx ? { ...x, variantId: e.target.value } : x)))}>
                  <option value="">— الموديل —</option>
                  {(variants ?? []).filter((v) => v.is_active).map((v) => (
                    <option key={v.id} value={v.id}>{variantLabel(v)} ({v.variant_code})</option>
                  ))}
                </NativeSelect>
                <Input type="number" min={1} placeholder="الكمية" value={l.qty} required dir="ltr" onChange={(e) => setLines((ls) => ls.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))} />
                <Input type="number" min={0} placeholder="تكلفة الوحدة" value={l.cost} required dir="ltr" onChange={(e) => setLines((ls) => ls.map((x, i) => (i === idx ? { ...x, cost: e.target.value } : x)))} />
                <Button type="button" variant="ghost" size="icon" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))} aria-label="حذف">
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { variantId: "", qty: "1", cost: "" }])}>
              <Plus /> صنف آخر
            </Button>
          </div>
          <div className="rounded-lg border bg-surface-2/40 p-3 text-sm">إجمالي الأمر: {formatMoney(total)}</div>
          <FormField label="ملاحظات">
            <Textarea name="notes" rows={2} />
          </FormField>
          <Button disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />} حفظ كمسودة</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function POSheet({ po, onClose }: { po: PO | undefined; onClose: () => void }) {
  const perms = usePermissions();
  const staffName = useStaffName();
  const invalidate = useInvalidate();
  const [receiveLine, setReceiveLine] = useState<PO["purchase_order_lines"][number] | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const approve = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("approve_purchase_order", { p_po_id: po!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم اعتماد أمر الشراء");
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!po) return null;
  const canReceive = perms.canManageInventory && (po.status === "approved" || po.status === "partially_received");
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-xl" dir="rtl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-3">
            <span className="font-mono text-lime" dir="ltr">{po.po_number}</span>
            <Badge variant={PO_STATUSES[po.status]?.tone ?? "muted"}>{PO_STATUSES[po.status]?.label}</Badge>
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-8">
          <div className="panel p-4">
            <Row label="المورد">{po.suppliers?.name}</Row>
            <Row label="أنشأه">{staffName(po.created_by)} — {formatDateTime(po.created_at)}</Row>
            {po.approved_by && <Row label="اعتمده">{staffName(po.approved_by)} — {formatDateTime(po.approved_at)}</Row>}
            <Row label="متوقع">{formatDate(po.expected_at)}</Row>
            <Row label="الإجمالي">{formatMoney(po.total)}</Row>
            {po.cancel_reason && <Row label="سبب الإلغاء">{po.cancel_reason}</Row>}
            {po.notes && <Row label="ملاحظات">{po.notes}</Row>}
          </div>
          <div className="flex flex-wrap gap-2">
            {po.status === "draft" && perms.isTopManager && (
              <Button onClick={() => approve.mutate()} disabled={approve.isPending}>
                <BadgeCheck /> اعتماد
              </Button>
            )}
            {(po.status === "draft" || po.status === "approved") && po.received === 0 && perms.canManageInventory && (
              <Button variant="outline" onClick={() => setCancelOpen(true)}>
                <XCircle /> إلغاء
              </Button>
            )}
          </div>
          <SimpleTable headers={["الموديل", "الكمية", "المستلم", "تكلفة الوحدة", ""]}>
            {po.purchase_order_lines.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="p-3">{variantLabel(l.product_variants)}</td>
                <td className="p-3">{formatNumber(l.quantity)}</td>
                <td className="p-3">{formatNumber(l.received_qty)}</td>
                <td className="p-3">{formatMoney(l.unit_cost)}</td>
                <td className="p-3">
                  {canReceive && l.received_qty < l.quantity && (
                    <Button size="sm" onClick={() => setReceiveLine(l)}>
                      <PackagePlus /> استلام وحدة
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </SimpleTable>
        </div>
        {receiveLine && <ReceiveDialog line={receiveLine} label={variantLabel(receiveLine.product_variants)} onClose={() => setReceiveLine(null)} invalidate={invalidate} />}
        <ReasonDialog
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          title="إلغاء أمر الشراء"
          confirmLabel="إلغاء الأمر"
          onConfirm={async (reason) => {
            const { error } = await supabase.rpc("cancel_purchase_order", { p_po_id: po.id, p_reason: reason });
            if (error) throw error;
            toast.success("تم إلغاء أمر الشراء");
            invalidate();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function ReceiveDialog({ line, label, onClose, invalidate }: { line: { id: string; quantity: number; received_qty: number }; label: string; onClose: () => void; invalidate: () => void }) {
  const { data: locations } = useLocations();
  const inspection = locations?.find((l) => l.location_type === "inspection")?.id;
  const [count, setCount] = useState(0);
  const m = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const fd = new FormData(form);
      const { error } = await supabase.rpc("receive_po_unit", {
        p_line_id: line.id,
        p_chassis: String(fd.get("chassis")),
        p_engine: String(fd.get("engine") || ""),
        p_location_id: String(fd.get("location")),
      });
      if (error) throw error;
      return form;
    },
    onSuccess: (form) => {
      toast.success("تم استلام الوحدة — تحت الفحص");
      invalidate();
      const n = count + 1;
      setCount(n);
      if (line.received_qty + n >= line.quantity) onClose();
      else {
        (form.elements.namedItem("chassis") as HTMLInputElement).value = "";
        (form.elements.namedItem("engine") as HTMLInputElement).value = "";
        (form.elements.namedItem("chassis") as HTMLInputElement).focus();
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>استلام {label}</DialogTitle>
          <DialogDescription>
            مستلم {formatNumber(line.received_qty + count)} من {formatNumber(line.quantity)}. سجّل كل وحدة برقم الشاسيه.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(e.currentTarget); }}>
          <FormField label="رقم الشاسيه *"><Input name="chassis" required dir="ltr" className="font-mono uppercase" autoFocus /></FormField>
          <FormField label="رقم الموتور"><Input name="engine" dir="ltr" className="font-mono uppercase" /></FormField>
          <FormField label="الموقع">
            <NativeSelect name="location" defaultValue={inspection}>
              {(locations ?? []).map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </NativeSelect>
          </FormField>
          <Button disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />} استلام</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
