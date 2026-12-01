import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  CalendarCheck,
  CalendarPlus,
  Clock,
  Loader2,
  Plus,
  Receipt,
  Wallet,
  XCircle,
} from "lucide-react";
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
} from "@/components/app/ui";
import {
  CustomerPicker,
  PaymentDialog,
  PaymentsTable,
  ReasonDialog,
  ReservationStatusBadge,
  Row,
} from "@/components/app/sales-ui";
import {
  RESERVATION_STATUSES,
  formatDateTime,
  formatMoney,
  formatNumber,
  settingsFromRows,
  verifiedDeposit,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import {
  useAvailableUnits,
  useOpenLeadsForCustomer,
  useSettings,
  variantLabel,
} from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/reservations")({
  validateSearch: z.object({ id: z.string().optional(), customer: z.string().optional() }),
  head: () => ({
    meta: brandPageMeta(
      "الحجوزات والعربون",
      "حجز الوحدات بالشاسيه وتحصيل العربون ومتابعة انتهاء مدة الحجز.",
    ),
  }),
  component: ReservationsPage,
});

const UNIT_SELECT =
  "chassis_number, engine_number, product_variants(variant_code, color, sale_price, minimum_sale_price, product_models(name, brands(name)))";

function useReservations() {
  return useQuery({
    queryKey: ["reservations"],
    queryFn: async () => {
      await supabase.rpc("expire_due_reservations");
      const { data, error } = await supabase
        .from("reservations")
        .select(
          `*, customers(id, full_name, customer_code), leads(id, lead_number), vehicle_units(${UNIT_SELECT}),
           payments(id, receipt_number, amount, method, reference, status, received_at, received_by, void_reason)`,
        )
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

export type ReservationRow = NonNullable<ReturnType<typeof useReservations>["data"]>[number];

function useInvalidateSales() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["reservations"] });
    qc.invalidateQueries({ queryKey: ["invoices"] });
    qc.invalidateQueries({ queryKey: ["units"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["leads"] });
  };
}

function ReservationsPage() {
  const perms = usePermissions();
  const { id, customer } = Route.useSearch();
  const navigate = useNavigate({ from: "/reservations" });
  const reservations = useReservations();
  const [newOpen, setNewOpen] = useState(!!customer);
  const [status, setStatus] = useState("active");
  const [q, setQ] = useState("");

  const all = reservations.data ?? [];
  const now = Date.now();
  const active = all.filter((r) => r.status === "draft" || r.status === "confirmed");
  const rows = useMemo(() => {
    const t = q.trim().toUpperCase();
    return all.filter((r) => {
      if (status === "active" && !(r.status === "draft" || r.status === "confirmed")) return false;
      if (status && status !== "active" && r.status !== status) return false;
      if (t) {
        const hay = [
          r.reservation_number,
          r.customers?.full_name,
          r.customers?.customer_code,
          r.vehicle_units?.chassis_number,
        ]
          .join(" ")
          .toUpperCase();
        if (!hay.includes(t)) return false;
      }
      return true;
    });
  }, [all, status, q]);

  return (
    <div>
      <PageHeader
        title="الحجوزات والعربون"
        description="الحجز يبدأ مسودة ويحجز الوحدة، ويتأكد تلقائيًا بعد مراجعة العربون. الحجز المنتهي يرجع الوحدة للبيع."
        actions={
          perms.isCrmUser && (
            <Button onClick={() => setNewOpen(true)}>
              <Plus /> حجز جديد
            </Button>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="بانتظار العربون"
          value={formatNumber(active.filter((r) => r.status === "draft").length)}
          tone="warning"
          icon={Clock}
        />
        <StatCard
          label="حجوزات مؤكدة"
          value={formatNumber(active.filter((r) => r.status === "confirmed").length)}
          tone="success"
          icon={CalendarCheck}
        />
        <StatCard
          label="تنتهي خلال 24 ساعة"
          value={formatNumber(
            active.filter((r) => new Date(r.expires_at).getTime() - now < 86_400_000).length,
          )}
          tone="destructive"
        />
        <StatCard
          label="عربون مراجَع (حجوزات نشطة)"
          value={formatMoney(active.reduce((s, r) => s + verifiedDeposit(r.payments), 0))}
          tone="lime"
          icon={Wallet}
        />
      </div>

      <div className="filter-bar mb-4 grid gap-2 sm:grid-cols-3">
        <Input
          placeholder="بحث برقم الحجز أو العميل أو الشاسيه"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          dir="auto"
        />
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">الحجوزات النشطة</option>
          <option value="">كل الحجوزات</option>
          {Object.entries(RESERVATION_STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      {reservations.isLoading ? (
        <Skeleton className="h-72" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="لا توجد حجوزات"
          text="اختر عميلًا ووحدة متاحة لبدء حجز جديد."
        />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">رقم الحجز</th>
                <th className="p-3 font-medium">العميل</th>
                <th className="p-3 font-medium">الوحدة</th>
                <th className="p-3 font-medium">السعر</th>
                <th className="p-3 font-medium">العربون (مراجَع / مطلوب)</th>
                <th className="p-3 font-medium">الحالة</th>
                <th className="p-3 font-medium">ينتهي</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isActive = r.status === "draft" || r.status === "confirmed";
                const soon = isActive && new Date(r.expires_at).getTime() - now < 86_400_000;
                return (
                  <tr
                    key={r.id}
                    className="cursor-pointer border-t hover:bg-accent/20"
                    onClick={() => navigate({ search: { id: r.id } })}
                  >
                    <td className="p-3 font-mono text-xs text-lime" dir="ltr">
                      {r.reservation_number}
                    </td>
                    <td className="p-3">{r.customers?.full_name}</td>
                    <td className="p-3">
                      <div>{variantLabel(r.vehicle_units?.product_variants)}</div>
                      <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {r.vehicle_units?.chassis_number}
                      </div>
                    </td>
                    <td className="p-3">{formatMoney(r.agreed_price)}</td>
                    <td className="p-3">
                      {formatMoney(verifiedDeposit(r.payments))} / {formatMoney(r.deposit_required)}
                    </td>
                    <td className="p-3">
                      <ReservationStatusBadge status={r.status} />
                    </td>
                    <td
                      className={
                        soon ? "p-3 text-xs text-destructive" : "p-3 text-xs text-muted-foreground"
                      }
                    >
                      {isActive ? formatDateTime(r.expires_at) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableShell>
      )}

      <NewReservationDialog
        open={newOpen}
        initialCustomer={customer}
        onOpenChange={(o) => {
          setNewOpen(o);
          if (!o && customer) navigate({ search: {} });
        }}
        onCreated={(rid) => navigate({ search: { id: rid } })}
      />
      <ReservationSheet
        reservation={all.find((r) => r.id === id)}
        onClose={() => navigate({ search: {} })}
      />
    </div>
  );
}

function NewReservationDialog({
  open,
  onOpenChange,
  onCreated,
  initialCustomer,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: string) => void;
  initialCustomer?: string | undefined;
}) {
  const settings = settingsFromRows(useSettings().data);
  const units = useAvailableUnits(open);
  const invalidate = useInvalidateSales();
  const [customerId, setCustomerId] = useState(initialCustomer ?? "");
  const [unitId, setUnitId] = useState("");
  const [price, setPrice] = useState("");
  const leads = useOpenLeadsForCustomer(customerId || null);
  const unit = units.data?.find((u) => u.id === unitId);

  useEffect(() => {
    if (open && initialCustomer) setCustomerId(initialCustomer);
  }, [open, initialCustomer]);

  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const { data, error } = await supabase.rpc("create_reservation", {
        p_customer_id: customerId,
        p_lead_id: (String(fd.get("lead") || "") || null) as string,
        p_unit_id: unitId,
        p_agreed_price: Number(price),
        p_deposit: Number(fd.get("deposit")),
        p_notes: String(fd.get("notes") || ""),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (rid) => {
      toast.success("تم إنشاء الحجز — سجّل العربون لتأكيده");
      invalidate();
      onOpenChange(false);
      setCustomerId("");
      setUnitId("");
      setPrice("");
      if (rid) onCreated(rid);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>حجز وحدة لعميل</DialogTitle>
          <DialogDescription>
            الحد الأدنى للعربون {formatMoney(settings.deposit_min_amount)} ومدة الحجز{" "}
            {formatNumber(settings.reservation_days)} أيام (قابلة للتعديل من الإعدادات).
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(new FormData(e.currentTarget));
          }}
        >
          <FormField label="العميل *">
            <CustomerPicker value={customerId} onChange={setCustomerId} />
          </FormField>
          {customerId && (leads.data?.length ?? 0) > 0 && (
            <FormField label="ربط بفرصة بيع (تتحول لمرحلة الحجز)">
              <NativeSelect name="lead" defaultValue={leads.data?.[0]?.id ?? ""}>
                <option value="">بدون</option>
                {leads.data?.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lead_number}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
          <FormField label="الوحدة المتاحة *">
            <NativeSelect
              value={unitId}
              required
              onChange={(e) => {
                setUnitId(e.target.value);
                const u = units.data?.find((x) => x.id === e.target.value);
                if (u?.product_variants?.sale_price)
                  setPrice(String(u.product_variants.sale_price));
              }}
            >
              <option value="">
                {units.isLoading
                  ? "جاري التحميل…"
                  : units.data?.length
                    ? "— اختر الوحدة —"
                    : "لا توجد وحدات متاحة"}
              </option>
              {units.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {variantLabel(u.product_variants)} — {u.chassis_number}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="السعر المتفق عليه (ج.م) *">
              <Input
                type="number"
                min={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                dir="ltr"
              />
              {unit?.product_variants?.sale_price != null && (
                <p className="text-[11px] text-muted-foreground">
                  سعر القائمة {formatMoney(unit.product_variants.sale_price)}
                </p>
              )}
            </FormField>
            <FormField label="العربون المطلوب (ج.م) *">
              <Input
                name="deposit"
                type="number"
                min={settings.deposit_min_amount}
                defaultValue={settings.deposit_min_amount || undefined}
                required
                dir="ltr"
              />
            </FormField>
          </div>
          <FormField label="ملاحظات">
            <Textarea name="notes" rows={2} />
          </FormField>
          <Button disabled={m.isPending || !customerId || !unitId}>
            {m.isPending && <Loader2 className="animate-spin" />} إنشاء الحجز
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReservationSheet({
  reservation: r,
  onClose,
}: {
  reservation: ReservationRow | undefined;
  onClose: () => void;
}) {
  const perms = usePermissions();
  const staffName = useStaffName();
  const invalidate = useInvalidateSales();
  const navigate = useNavigate();
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [days, setDays] = useState("2");
  const extend = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("extend_reservation", {
        p_reservation_id: r!.id,
        p_days: Number(days),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم تمديد الحجز");
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!r) return null;
  const isActive = r.status === "draft" || r.status === "confirmed";
  const verified = verifiedDeposit(r.payments);
  const pending = r.payments
    .filter((p) => p.status === "pending_verification")
    .reduce((s, p) => s + Number(p.amount), 0);
  const canCancel =
    isActive && (perms.isManager || (perms.isCrmUser && r.created_by === perms.me?.id));

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-xl" dir="rtl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-3">
            <span className="font-mono text-lime" dir="ltr">
              {r.reservation_number}
            </span>
            <ReservationStatusBadge status={r.status} />
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-8">
          <div className="panel p-4">
            <Row label="العميل">
              <Link
                to="/customers/$id"
                params={{ id: r.customer_id }}
                className="text-lime hover:underline"
              >
                {r.customers?.full_name}
              </Link>
            </Row>
            {r.leads && (
              <Row label="الفرصة">
                <Link
                  to="/leads/$id"
                  params={{ id: r.leads.id }}
                  className="text-lime hover:underline"
                  dir="ltr"
                >
                  {r.leads.lead_number}
                </Link>
              </Row>
            )}
            <Row label="الوحدة">{variantLabel(r.vehicle_units?.product_variants)}</Row>
            <Row label="الشاسيه / الموتور">
              <span className="font-mono text-xs" dir="ltr">
                {r.vehicle_units?.chassis_number} / {r.vehicle_units?.engine_number ?? "—"}
              </span>
            </Row>
            <Row label="السعر المتفق عليه">{formatMoney(r.agreed_price)}</Row>
            <Row label="العربون المطلوب">{formatMoney(r.deposit_required)}</Row>
            <Row label="عربون مراجَع">{formatMoney(verified)}</Row>
            {pending > 0 && <Row label="بانتظار المراجعة">{formatMoney(pending)}</Row>}
            <Row label="ينتهي">{formatDateTime(r.expires_at)}</Row>
            <Row label="أنشأه">
              {staffName(r.created_by)} — {formatDateTime(r.created_at)}
            </Row>
            {r.cancel_reason && <Row label="سبب الإلغاء">{r.cancel_reason}</Row>}
            {r.notes && <Row label="ملاحظات">{r.notes}</Row>}
          </div>

          {isActive && (
            <div className="flex flex-wrap gap-2">
              {perms.canCollect && (
                <Button onClick={() => setPayOpen(true)}>
                  <Wallet /> تسجيل عربون
                </Button>
              )}
              {r.status === "confirmed" && perms.isCrmUser && (
                <Button
                  variant="secondary"
                  onClick={() => navigate({ to: "/sales", search: { from: r.id } })}
                >
                  <Receipt /> تحويل لفاتورة
                </Button>
              )}
              {canCancel && (
                <Button variant="outline" onClick={() => setCancelOpen(true)}>
                  <XCircle /> إلغاء الحجز
                </Button>
              )}
            </div>
          )}

          {isActive && perms.isManager && (
            <div className="flex items-end gap-2">
              <FormField label="تمديد بعدد أيام" className="w-32">
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  dir="ltr"
                />
              </FormField>
              <Button variant="outline" onClick={() => extend.mutate()} disabled={extend.isPending}>
                <CalendarPlus /> تمديد
              </Button>
            </div>
          )}

          <div>
            <h3 className="mb-2 font-semibold">إيصالات العربون</h3>
            <PaymentsTable payments={r.payments} invalidate={invalidate} />
          </div>
        </div>

        <PaymentDialog
          open={payOpen}
          onOpenChange={setPayOpen}
          target={{ reservationId: r.id, title: `عربون الحجز ${r.reservation_number}` }}
          suggested={Math.max(Number(r.deposit_required) - verified - pending, 0)}
          invalidate={invalidate}
        />
        <ReasonDialog
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          title="إلغاء الحجز"
          description="الوحدة ترجع متاحة للبيع. رد العربون يتم من الحسابات."
          confirmLabel="إلغاء الحجز"
          onConfirm={async (reason) => {
            const { error } = await supabase.rpc("cancel_reservation", {
              p_reservation_id: r.id,
              p_reason: reason,
            });
            if (error) throw error;
            toast.success("تم إلغاء الحجز");
            invalidate();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
