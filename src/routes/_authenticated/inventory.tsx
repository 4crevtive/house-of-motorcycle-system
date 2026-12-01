import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Boxes, CheckCircle2, MoveRight, PackagePlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  EmptyState,
  FormField,
  NativeSelect,
  PageHeader,
  StatCard,
  TableShell,
  UnitStatusBadge,
} from "@/components/app/ui";
import {
  CATEGORIES,
  MOVEMENT_TYPES,
  UNIT_CONDITIONS,
  UNIT_STATUSES,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import { useLocations, useSuppliers, useVariants, variantLabel } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/inventory")({
  validateSearch: z.object({ unit: z.string().optional() }),
  head: () => ({
    meta: brandPageMeta("المخزون بالشاسيه", "كل مركبة برقم شاسيه فريد وسجل حركة كامل."),
  }),
  component: InventoryPage,
});

function useUnits() {
  return useQuery({
    queryKey: ["units"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_units")
        .select(
          "*, product_variants(variant_code, color, sale_price, product_models(name, category, model_year, brands(name))), stock_locations(name), suppliers(name)",
        )
        .order("received_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

function InventoryPage() {
  const perms = usePermissions();
  const { unit } = Route.useSearch();
  const navigate = useNavigate({ from: "/inventory" });
  const units = useUnits();
  const costs = useQuery({
    queryKey: ["unit-costs"],
    enabled: perms.canSeeCost,
    queryFn: async () => {
      const { data, error } = await supabase.from("vehicle_unit_costs").select("*");
      if (error) throw error;
      return new Map(data.map((c) => [c.vehicle_unit_id, c]));
    },
  });
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");

  const rows = useMemo(() => {
    const nq = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return (units.data ?? []).filter((u) => {
      if (status && u.lifecycle_status !== status) return false;
      if (category && u.product_variants?.product_models?.category !== category) return false;
      if (q) {
        const label = variantLabel(u.product_variants);
        if (
          !(nq && (u.chassis_normalized ?? "").includes(nq)) &&
          !(u.engine_number ?? "").toUpperCase().includes(q.toUpperCase()) &&
          !label.includes(q)
        )
          return false;
      }
      return true;
    });
  }, [units.data, q, status, category]);

  const count = (s: string) => (units.data ?? []).filter((u) => u.lifecycle_status === s).length;

  return (
    <div>
      <PageHeader
        title="المخزون بالشاسيه"
        description="كل مركبة فعلية برقم شاسيه فريد وسجل حركة كامل"
        actions={
          perms.canManageInventory && (
            <Button onClick={() => setReceiveOpen(true)}>
              <PackagePlus /> استلام مركبة
            </Button>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="متاح للبيع" value={formatNumber(count("available"))} tone="success" />
        <StatCard
          label="تحت الفحص"
          value={formatNumber(count("in_inspection") + count("returned"))}
          tone="warning"
        />
        <StatCard label="محجوز" value={formatNumber(count("reserved"))} />
        <StatCard
          label="إجمالي الوحدات"
          value={formatNumber(units.data?.length ?? 0)}
          tone="lime"
        />
      </div>

      <div className="filter-bar mb-4 grid gap-2 sm:grid-cols-3">
        <Input
          placeholder="بحث بالشاسيه، الموتور أو الموديل"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          dir="auto"
        />
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">كل الحالات</option>
          {Object.entries(UNIT_STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">كل الفئات</option>
          {Object.entries(CATEGORIES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
      </div>

      {units.isLoading ? (
        <Skeleton className="h-72" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="لا توجد وحدات"
          text="أضف الموديلات من الكتالوج أولًا، ثم سجّل استلام المركبات برقم الشاسيه."
        />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">الشاسيه</th>
                <th className="p-3 font-medium">الموتور</th>
                <th className="p-3 font-medium">الموديل</th>
                <th className="p-3 font-medium">الفئة</th>
                <th className="p-3 font-medium">الموقع</th>
                <th className="p-3 font-medium">الحالة</th>
                <th className="p-3 font-medium">سعر البيع</th>
                {perms.canSeeCost && <th className="p-3 font-medium">التكلفة</th>}
                <th className="p-3 font-medium">الاستلام</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const cost = costs.data?.get(u.id);
                return (
                  <tr
                    key={u.id}
                    className="cursor-pointer border-t hover:bg-accent/20"
                    onClick={() => navigate({ search: { unit: u.id } })}
                  >
                    <td className="p-3 font-mono text-xs text-lime" dir="ltr">
                      {u.chassis_number}
                    </td>
                    <td className="p-3 font-mono text-xs" dir="ltr">
                      {u.engine_number ?? "—"}
                    </td>
                    <td className="p-3">{variantLabel(u.product_variants)}</td>
                    <td className="p-3">
                      {CATEGORIES[u.product_variants?.product_models?.category ?? ""]}
                    </td>
                    <td className="p-3">{u.stock_locations?.name ?? "—"}</td>
                    <td className="p-3">
                      <UnitStatusBadge status={u.lifecycle_status} />
                    </td>
                    <td className="p-3">{formatMoney(u.product_variants?.sale_price)}</td>
                    {perms.canSeeCost && (
                      <td className="p-3">
                        {cost
                          ? formatMoney(Number(cost.purchase_cost) + Number(cost.landed_cost))
                          : "—"}
                      </td>
                    )}
                    <td className="p-3 text-xs text-muted-foreground">
                      {formatDate(u.received_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableShell>
      )}

      <ReceiveDialog open={receiveOpen} onOpenChange={setReceiveOpen} />
      <UnitSheet unitId={unit} onClose={() => navigate({ search: {} })} />
    </div>
  );
}

function ReceiveDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: variants } = useVariants();
  const { data: locations } = useLocations();
  const { data: suppliers } = useSuppliers();
  const qc = useQueryClient();
  const [entry, setEntry] = useState("purchase");
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const cost = String(fd.get("purchase_cost") || "");
      const landed = String(fd.get("landed_cost") || "");
      const { error } = await supabase.rpc("receive_vehicle", {
        p_variant_id: String(fd.get("variant")),
        p_chassis: String(fd.get("chassis")),
        p_engine: String(fd.get("engine") || ""),
        p_location_id: String(fd.get("location")),
        p_supplier_id: (String(fd.get("supplier") || "") || null) as string,
        p_entry_source: entry,
        p_purchase_cost: (cost ? Number(cost) : null) as number,
        p_landed_cost: landed ? Number(landed) : 0,
        p_notes: String(fd.get("notes") || ""),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم استلام المركبة — حالتها الآن تحت الفحص");
      qc.invalidateQueries({ queryKey: ["units"] });
      qc.invalidateQueries({ queryKey: ["unit-costs"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const inspection = locations?.find((l) => l.location_type === "inspection")?.id;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>استلام مركبة جديدة</DialogTitle>
          <DialogDescription>
            المركبة تدخل «تحت الفحص» ولا تُتاح للبيع إلا بعد اجتياز الفحص.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(new FormData(e.currentTarget));
          }}
        >
          <FormField label="الموديل / الإصدار *" className="sm:col-span-2">
            <NativeSelect name="variant" required defaultValue="">
              <option value="">— اختر —</option>
              {(variants ?? [])
                .filter((v) => v.is_active)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {variantLabel(v)} ({v.variant_code})
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <FormField label="رقم الشاسيه *">
            <Input name="chassis" required dir="ltr" className="font-mono uppercase" />
          </FormField>
          <FormField label="رقم الموتور">
            <Input name="engine" dir="ltr" className="font-mono uppercase" />
          </FormField>
          <FormField label="مصدر الدخول">
            <NativeSelect value={entry} onChange={(e) => setEntry(e.target.value)}>
              <option value="purchase">شراء من مورد</option>
              <option value="opening_balance">رصيد افتتاحي</option>
            </NativeSelect>
          </FormField>
          <FormField label={entry === "purchase" ? "المورد *" : "المورد"}>
            <NativeSelect name="supplier" required={entry === "purchase"} defaultValue="">
              <option value="">— اختر —</option>
              {(suppliers ?? [])
                .filter((s) => s.is_active)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <FormField label="الموقع">
            <NativeSelect name="location" required defaultValue={inspection} key={inspection}>
              {(locations ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <div />
          <FormField label="تكلفة الشراء (ج.م)">
            <Input name="purchase_cost" type="number" min={0} dir="ltr" />
          </FormField>
          <FormField label="تكاليف تحميل / نقل (ج.م)">
            <Input name="landed_cost" type="number" min={0} dir="ltr" />
          </FormField>
          <FormField label="ملاحظات" className="sm:col-span-2">
            <Textarea name="notes" rows={2} />
          </FormField>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              إلغاء
            </Button>
            <Button disabled={m.isPending}>تسجيل الاستلام</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UnitSheet({ unitId, onClose }: { unitId?: string | undefined; onClose: () => void }) {
  const perms = usePermissions();
  const staffName = useStaffName();
  const qc = useQueryClient();
  const { data: locations } = useLocations();
  const [target, setTarget] = useState("");
  const q = useQuery({
    queryKey: ["unit", unitId],
    enabled: !!unitId,
    queryFn: async () => {
      const [u, mv] = await Promise.all([
        supabase
          .from("vehicle_units")
          .select(
            "*, product_variants(variant_code, color, sale_price, product_models(name, category, model_year, engine_cc, brands(name))), stock_locations(name), suppliers(name)",
          )
          .eq("id", unitId!)
          .maybeSingle(),
        supabase
          .from("inventory_movements")
          .select(
            "*, from:stock_locations!inventory_movements_from_location_id_fkey(name), to:stock_locations!inventory_movements_to_location_id_fkey(name)",
          )
          .eq("vehicle_unit_id", unitId!)
          .order("occurred_at", { ascending: false }),
      ]);
      if (u.error) throw u.error;
      return { unit: u.data, movements: mv.data ?? [] };
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["unit", unitId] });
    qc.invalidateQueries({ queryKey: ["units"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const pass = useMutation({
    mutationFn: async () => {
      const showroom = locations?.find((l) => l.location_type === "showroom")?.id ?? null;
      const { error } = await supabase.rpc("pass_unit_inspection", {
        p_unit_id: unitId!,
        p_location_id: showroom as string,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("اجتازت الفحص وأصبحت متاحة للبيع");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const transfer = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("transfer_unit", {
        p_unit_id: unitId!,
        p_to_location: target,
        p_notes: "",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم نقل الوحدة");
      setTarget("");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const u = q.data?.unit;
  return (
    <Sheet open={!!unitId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-md" dir="rtl">
        <SheetHeader>
          <SheetTitle className="text-right">
            {u ? variantLabel(u.product_variants) : "…"}
          </SheetTitle>
        </SheetHeader>
        {u && (
          <div className="mt-4 space-y-5 text-sm">
            <div className="panel space-y-2 p-4">
              <Line
                label="الشاسيه"
                value={
                  <span className="font-mono text-lime" dir="ltr">
                    {u.chassis_number}
                  </span>
                }
              />
              <Line
                label="الموتور"
                value={
                  <span className="font-mono" dir="ltr">
                    {u.engine_number ?? "—"}
                  </span>
                }
              />
              <Line label="الحالة" value={<UnitStatusBadge status={u.lifecycle_status} />} />
              <Line label="الحالة الفنية" value={UNIT_CONDITIONS[u.condition_status]} />
              <Line label="الموقع" value={u.stock_locations?.name} />
              <Line
                label="المورد"
                value={
                  u.suppliers?.name ?? (u.entry_source === "opening_balance" ? "رصيد افتتاحي" : "—")
                }
              />
              <Line label="سنة الموديل" value={u.product_variants?.product_models?.model_year} />
              <Line
                label="سعة الموتور"
                value={
                  u.product_variants?.product_models?.engine_cc
                    ? `${u.product_variants.product_models.engine_cc} cc`
                    : null
                }
              />
              <Line label="سعر البيع" value={formatMoney(u.product_variants?.sale_price)} />
              <Line label="تاريخ الاستلام" value={formatDateTime(u.received_at)} />
            </div>
            {perms.canManageInventory && (
              <div className="space-y-3">
                {(u.lifecycle_status === "in_inspection" || u.lifecycle_status === "returned") && (
                  <Button
                    className="w-full"
                    onClick={() => pass.mutate()}
                    disabled={pass.isPending}
                  >
                    <CheckCircle2 /> اجتاز الفحص — إتاحة للبيع
                  </Button>
                )}
                <div className="flex gap-2">
                  <NativeSelect value={target} onChange={(e) => setTarget(e.target.value)}>
                    <option value="">نقل إلى…</option>
                    {(locations ?? []).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    variant="secondary"
                    disabled={!target || transfer.isPending}
                    onClick={() => transfer.mutate()}
                  >
                    <MoveRight /> نقل
                  </Button>
                </div>
              </div>
            )}
            <div>
              <h3 className="mb-3 font-semibold">سجل الحركة</h3>
              <ol className="relative space-y-3 border-r pr-5">
                {q.data!.movements.map((m) => (
                  <li key={m.id} className="relative">
                    <span className="absolute -right-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-lime" />
                    <div className="font-medium">{MOVEMENT_TYPES[m.movement_type]}</div>
                    <div className="text-xs text-muted-foreground">
                      {[m.from?.name, m.to?.name].filter(Boolean).join(" ← ")} •{" "}
                      {formatDateTime(m.occurred_at)} • {staffName(m.performed_by)}
                    </div>
                    {m.notes && <div className="text-xs text-muted-foreground">{m.notes}</div>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span>{value || "—"}</span>
    </div>
  );
}
