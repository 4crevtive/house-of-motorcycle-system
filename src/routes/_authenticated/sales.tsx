import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  AlertTriangle,
  BadgeCheck,
  CreditCard,
  FilePlus2,
  Loader2,
  PackageCheck,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
  Wallet,
  XCircle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  DeliveryStatusBadge,
  InvoiceStatusBadge,
  PaymentDialog,
  PaymentsTable,
  ReasonDialog,
  Row,
} from "@/components/app/sales-ui";
import {
  DELIVERY_CHECKLIST,
  INVOICE_STATUSES,
  SALE_PAYMENT_TYPES,
  cairoToday,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  discountLimitPct,
  installmentPlan,
  invoiceApproval,
  invoiceBalance,
  invoiceTotals,
  settingsFromRows,
  verifiedDeposit,
  type InvoiceLineInput,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import {
  useAvailableUnits,
  useFinanceChargeSupport,
  useOpenLeadsForCustomer,
  useSettings,
  variantLabel,
} from "@/lib/queries";
import { CustomerQuickAdd } from "@/components/app/CustomerQuickAdd";

export const Route = createFileRoute("/_authenticated/sales")({
  validateSearch: z.object({
    id: z.string().optional(),
    from: z.string().optional(),
    customer: z.string().optional(),
    create: z.string().optional(),
  }),
  head: () => ({
    meta: brandPageMeta(
      "المبيعات والفواتير",
      "فواتير البيع بالشاسيه مع حدود الخصم والموافقات والتحصيل والتسليم.",
    ),
  }),
  component: SalesPage,
});

const UNIT_SELECT =
  "chassis_number, engine_number, product_variants(variant_code, color, product_models(name, brands(name)))";

function useInvoices() {
  return useQuery({
    queryKey: ["invoices"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select(
          `*, customers(id, full_name, customer_code), leads(id, lead_number), reservations(id, reservation_number),
           installment_contracts(id, contract_number),
           sales_invoice_lines(id, vehicle_unit_id, list_price, minimum_price, unit_price, vehicle_units(${UNIT_SELECT})),
           payments(id, receipt_number, amount, method, reference, status, received_at, received_by, void_reason)`,
        )
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}
type InvoiceRow = NonNullable<ReturnType<typeof useInvoices>["data"]>[number];

const balanceOf = (i: InvoiceRow) =>
  i.status === "cancelled" ? 0 : invoiceBalance(i.total, i.deposit_applied, i.payments);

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

function SalesPage() {
  const perms = usePermissions();
  const { id, from, customer: customerParam, create } = Route.useSearch();
  const navigate = useNavigate({ from: "/sales" });
  const invoices = useInvoices();
  const [newOpen, setNewOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [pickedCustomer, setPickedCustomer] = useState<string | undefined>(customerParam);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (from || create || customerParam) setNewOpen(true);
  }, [from, create, customerParam]);

  useEffect(() => {
    if (customerParam) setPickedCustomer(customerParam);
  }, [customerParam]);

  const closeSearch = () => {
    if (from || create || customerParam) navigate({ search: {} });
  };

  const all = invoices.data ?? [];
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const approvedThisMonth = all.filter(
    (i) => i.status === "approved" && i.approved_at && new Date(i.approved_at) >= monthStart,
  );

  const rows = useMemo(() => {
    const t = q.trim().toUpperCase();
    return all.filter((i) => {
      if (status === "awaiting_delivery") {
        if (!(i.status === "approved" && i.delivery_status === "pending")) return false;
      } else if (status === "has_balance") {
        if (balanceOf(i) <= 0) return false;
      } else if (status && i.status !== status) return false;
      if (t) {
        const hay = [
          i.invoice_number,
          i.customers?.full_name,
          i.customers?.customer_code,
          ...i.sales_invoice_lines.map((l) => l.vehicle_units?.chassis_number),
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
        title="المبيعات والفواتير"
        description="اعتماد البيع منفصل عن التحصيل ومنفصل عن التسليم. الخصم فوق حدك يذهب لموافقة المدير."
        actions={
          perms.isCrmUser && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setCustomerOpen(true)}>
                <UserPlus /> عميل جديد
              </Button>
              <Button onClick={() => setNewOpen(true)}>
                <Plus /> بيع جديد
              </Button>
            </div>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="مبيعات معتمدة هذا الشهر"
          value={formatMoney(approvedThisMonth.reduce((s, i) => s + Number(i.total), 0))}
          tone="lime"
          icon={BadgeCheck}
          hint={`${formatNumber(approvedThisMonth.length)} فاتورة`}
        />
        <StatCard
          label="بانتظار موافقة الخصم"
          value={formatNumber(all.filter((i) => i.status === "pending_approval").length)}
          tone="warning"
          icon={AlertTriangle}
        />
        <StatCard
          label="متبقي على العملاء"
          value={formatMoney(all.reduce((s, i) => s + Math.max(balanceOf(i), 0), 0))}
          tone="destructive"
          icon={Wallet}
        />
        <StatCard
          label="بانتظار التسليم"
          value={formatNumber(
            all.filter((i) => i.status === "approved" && i.delivery_status === "pending").length,
          )}
          icon={PackageCheck}
        />
      </div>

      <div className="filter-bar mb-4 grid gap-2 sm:grid-cols-3">
        <Input
          placeholder="بحث برقم الفاتورة أو العميل أو الشاسيه"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          dir="auto"
        />
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">كل الفواتير</option>
          {Object.entries(INVOICE_STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
          <option value="has_balance">عليها متبقي</option>
          <option value="awaiting_delivery">بانتظار التسليم</option>
        </NativeSelect>
      </div>

      {invoices.isLoading ? (
        <Skeleton className="h-72" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="لا توجد فواتير"
          text="أنشئ فاتورة من حجز مؤكد أو مباشرة لوحدة متاحة."
        />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">الفاتورة</th>
                <th className="p-3 font-medium">العميل</th>
                <th className="p-3 font-medium">الوحدات</th>
                <th className="p-3 font-medium">الإجمالي</th>
                <th className="p-3 font-medium">المتبقي</th>
                <th className="p-3 font-medium">الحالة</th>
                <th className="p-3 font-medium">التسليم</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr
                  key={i.id}
                  className="cursor-pointer border-t hover:bg-accent/20"
                  onClick={() => navigate({ search: { id: i.id } })}
                >
                  <td className="p-3">
                    <div className="font-mono text-xs text-lime" dir="ltr">
                      {i.invoice_number}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {formatDateTime(i.created_at)}
                    </div>
                  </td>
                  <td className="p-3">{i.customers?.full_name}</td>
                  <td className="p-3">
                    {i.sales_invoice_lines.map((l) => (
                      <div key={l.id} className="text-xs">
                        {variantLabel(l.vehicle_units?.product_variants)}
                      </div>
                    ))}
                  </td>
                  <td className="p-3">
                    {formatMoney(i.total)}
                    <div className="text-[11px] text-muted-foreground">
                      {SALE_PAYMENT_TYPES[i.payment_type]}
                    </div>
                  </td>
                  <td
                    className={
                      balanceOf(i) > 0
                        ? "p-3 font-medium text-destructive"
                        : "p-3 text-muted-foreground"
                    }
                  >
                    {formatMoney(balanceOf(i))}
                  </td>
                  <td className="p-3">
                    <InvoiceStatusBadge status={i.status} />
                  </td>
                  <td className="p-3">
                    {i.status !== "cancelled" && <DeliveryStatusBadge status={i.delivery_status} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <NewInvoiceDialog
        open={newOpen}
        fromReservation={from}
        initialCustomer={pickedCustomer}
        onOpenChange={(o) => {
          setNewOpen(o);
          if (!o) {
            setPickedCustomer(undefined);
            closeSearch();
          }
        }}
        onCreated={(iid) => {
          setPickedCustomer(undefined);
          navigate({ search: { id: iid } });
        }}
      />
      <InvoiceSheet
        invoice={all.find((i) => i.id === id)}
        onClose={() => navigate({ search: {} })}
      />
      <CustomerQuickAdd
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        onCreated={(c) => {
          setPickedCustomer(c.id);
          setNewOpen(true);
        }}
      />
    </div>
  );
}

type Line = {
  unitId: string;
  label: string;
  chassis: string;
  listPrice: number | null;
  minimumPrice: number | null;
  price: string;
};

function useConfirmedReservations(enabled: boolean) {
  return useQuery({
    queryKey: ["reservations", "confirmed"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reservations")
        .select(
          "id, reservation_number, customer_id, lead_id, vehicle_unit_id, agreed_price, customers(full_name), vehicle_units(chassis_number, product_variants(variant_code, color, sale_price, minimum_sale_price, product_models(name, brands(name)))), payments(amount, status)",
        )
        .eq("status", "confirmed")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

function NewInvoiceDialog({
  open,
  onOpenChange,
  fromReservation,
  initialCustomer,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  fromReservation?: string | undefined;
  initialCustomer?: string | undefined;
  onCreated: (id: string) => void;
}) {
  const perms = usePermissions();
  const settings = settingsFromRows(useSettings().data);
  const interestSupport = useFinanceChargeSupport().data ?? false;
  const units = useAvailableUnits(open);
  const reservations = useConfirmedReservations(open);
  const invalidate = useInvalidateSales();
  const [reservationId, setReservationId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [leadId, setLeadId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [paymentType, setPaymentType] = useState("cash");
  const [discountReason, setDiscountReason] = useState("");
  const [notes, setNotes] = useState("");
  const [count, setCount] = useState("12");
  const [interval, setInterval] = useState("1");
  const [pct, setPct] = useState("0");
  const [gName, setGName] = useState("");
  const [gPhone, setGPhone] = useState("");
  const [firstDue, setFirstDue] = useState(() => {
    const d = new Date(cairoToday() + "T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 10);
  });
  const leads = useOpenLeadsForCustomer(customerId || null);
  const reservation = reservations.data?.find((r) => r.id === reservationId);
  const canPlan = perms.canFinance || perms.isManager;
  const maxCount = settings.installment_max_months || 36;
  const maxPct = settings.installment_interest_max_pct || 50;

  function reset() {
    setReservationId("");
    setCustomerId("");
    setLeadId("");
    setLines([]);
    setPaymentType("cash");
    setDiscountReason("");
    setNotes("");
    setCount("12");
    setInterval("1");
    setPct("0");
    setGName("");
    setGPhone("");
  }

  function applyReservation(rid: string) {
    setReservationId(rid);
    const r = reservations.data?.find((x) => x.id === rid);
    if (!r) {
      setLines([]);
      return;
    }
    setCustomerId(r.customer_id);
    setLeadId(r.lead_id ?? "");
    const v = r.vehicle_units?.product_variants;
    setLines([
      {
        unitId: r.vehicle_unit_id,
        label: variantLabel(v),
        chassis: r.vehicle_units?.chassis_number ?? "",
        listPrice: v?.sale_price ?? null,
        minimumPrice: v?.minimum_sale_price ?? null,
        price: String(r.agreed_price),
      },
    ]);
  }

  useEffect(() => {
    if (open && fromReservation && reservations.data && reservationId !== fromReservation)
      applyReservation(fromReservation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fromReservation, reservations.data]);

  useEffect(() => {
    if (open && initialCustomer) setCustomerId(initialCustomer);
  }, [open, initialCustomer]);

  const inputs: InvoiceLineInput[] = lines.map((l) => ({
    listPrice: l.listPrice,
    minimumPrice: l.minimumPrice,
    unitPrice: Number(l.price || 0),
  }));
  const totals = invoiceTotals(inputs);
  const approval = invoiceApproval(perms.roles, settings, inputs);
  const deposit = reservation ? verifiedDeposit(reservation.payments) : 0;
  const pickable = (units.data ?? []).filter((u) => !lines.some((l) => l.unitId === u.id));
  const plan = installmentPlan(totals.total - deposit, Number(pct) || 0, Number(count) || 0);
  const wantsPlan = paymentType === "installments" && canPlan;

  const m = useMutation({
    mutationFn: async () => {
      if (wantsPlan && !approval.needsApproval && interestSupport) {
        const { data, error } = await supabase.rpc("create_installment_sale", {
          p_customer_id: customerId,
          p_lead_id: (leadId || null) as string,
          p_reservation_id: (reservationId || null) as string,
          p_unit_ids: lines.map((l) => l.unitId),
          p_prices: lines.map((l) => Number(l.price)),
          p_discount_reason: discountReason,
          p_notes: notes,
          p_count: Number(count),
          p_first_due: firstDue,
          p_interval_months: Number(interval),
          p_interest_pct: Number(pct) || 0,
          p_guarantor_name: gName,
          p_guarantor_phone: gPhone,
        });
        if (error) throw error;
        const r = data as unknown as {
          invoice_id: string;
          contract_id: string | null;
          needs_approval: boolean;
        };
        return {
          id: r.invoice_id,
          needsApproval: r.needs_approval,
          planCreated: !!r.contract_id,
          planError: null as string | null,
        };
      }

      const { data, error } = await supabase.rpc("create_invoice", {
        p_customer_id: customerId,
        p_lead_id: (leadId || null) as string,
        p_reservation_id: (reservationId || null) as string,
        p_unit_ids: lines.map((l) => l.unitId),
        p_prices: lines.map((l) => Number(l.price)),
        p_payment_type: paymentType,
        p_discount_reason: discountReason,
        p_notes: notes,
      });
      if (error) throw error;
      const iid = data as string | null;
      if (!iid || !wantsPlan || approval.needsApproval) {
        return {
          id: iid,
          needsApproval: approval.needsApproval,
          planCreated: false,
          planError: null as string | null,
        };
      }
      try {
        const { error: contractError } = await supabase.rpc("create_installment_contract", {
          p_invoice_id: iid,
          p_count: Number(count),
          p_first_due: firstDue,
          p_interval_months: Number(interval),
          p_guarantor_name: gName,
          p_guarantor_phone: gPhone,
          p_notes: "",
        });
        if (contractError) throw contractError;
        return {
          id: iid,
          needsApproval: false,
          planCreated: true,
          planError: null as string | null,
        };
      } catch (e) {
        return {
          id: iid,
          needsApproval: false,
          planCreated: false,
          planError: errorMessage(e),
        };
      }
    },
    onSuccess: ({ id: iid, needsApproval, planCreated, planError }) => {
      if (planError) {
        toast.warning(`تم إنشاء الفاتورة، لكن عقد التقسيط لم يُنشأ: ${planError}`, {
          duration: 8000,
        });
      } else if (planCreated) {
        toast.success("تم البيع وإنشاء عقد التقسيط بالأقساط والفائدة");
      } else {
        toast.success(
          needsApproval
            ? "تم إنشاء الفاتورة — بانتظار موافقة المدير على الخصم، ثم أنشئ العقد من التقسيط"
            : "تم إنشاء الفاتورة واعتمادها",
        );
      }
      invalidate();
      reset();
      onOpenChange(false);
      if (iid) onCreated(iid);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>فاتورة بيع جديدة</DialogTitle>
          <DialogDescription>
            حد الخصم المسموح لك بدون موافقة:{" "}
            {perms.isTopManager ? "بدون حد." : <DiscountLimitText />}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          {(reservations.data?.length ?? 0) > 0 && (
            <FormField label="من حجز مؤكد (يُخصم العربون مرة واحدة)">
              <NativeSelect
                value={reservationId}
                onChange={(e) => applyReservation(e.target.value)}
              >
                <option value="">بيع مباشر بدون حجز</option>
                {reservations.data?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reservation_number} — {r.customers?.full_name} —{" "}
                    {r.vehicle_units?.chassis_number}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          {!reservationId && (
            <FormField label="العميل *">
              <CustomerPicker
                value={customerId}
                onChange={(v) => {
                  setCustomerId(v);
                  setLeadId("");
                }}
              />
            </FormField>
          )}
          {customerId && !reservationId && (leads.data?.length ?? 0) > 0 && (
            <FormField label="ربط بفرصة بيع (تتحول إلى «تم البيع» عند الاعتماد)">
              <NativeSelect value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">بدون</option>
                {leads.data?.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lead_number}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          <div className="space-y-2">
            <div className="text-sm font-medium">الوحدات</div>
            {lines.map((l, idx) => {
              const below = l.minimumPrice !== null && Number(l.price || 0) < l.minimumPrice;
              return (
                <div
                  key={l.unitId}
                  className="grid items-end gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_10rem_auto]"
                >
                  <div>
                    <div className="text-sm">{l.label}</div>
                    <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                      {l.chassis}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      سعر القائمة {formatMoney(l.listPrice)}
                      {l.minimumPrice !== null && ` • الحد الأدنى ${formatMoney(l.minimumPrice)}`}
                    </div>
                  </div>
                  <FormField label="سعر البيع">
                    <Input
                      type="number"
                      min={0}
                      value={l.price}
                      required
                      dir="ltr"
                      className={below ? "border-destructive" : undefined}
                      onChange={(e) =>
                        setLines((ls) =>
                          ls.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x)),
                        )
                      }
                    />
                  </FormField>
                  {!(reservation && reservation.vehicle_unit_id === l.unitId) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))}
                      aria-label="حذف"
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              );
            })}
            <NativeSelect
              value=""
              onChange={(e) => {
                const u = units.data?.find((x) => x.id === e.target.value);
                if (!u) return;
                const v = u.product_variants;
                setLines((ls) => [
                  ...ls,
                  {
                    unitId: u.id,
                    label: variantLabel(v),
                    chassis: u.chassis_number,
                    listPrice: v?.sale_price ?? null,
                    minimumPrice: v?.minimum_sale_price ?? null,
                    price: v?.sale_price != null ? String(v.sale_price) : "",
                  },
                ]);
              }}
            >
              <option value="">
                {pickable.length ? "+ إضافة وحدة متاحة" : "لا توجد وحدات متاحة أخرى"}
              </option>
              {pickable.map((u) => (
                <option key={u.id} value={u.id}>
                  {variantLabel(u.product_variants)} — {u.chassis_number}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="نوع الدفع">
              <NativeSelect value={paymentType} onChange={(e) => setPaymentType(e.target.value)}>
                {Object.entries(SALE_PAYMENT_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="ملاحظات">
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>
          </div>

          {paymentType === "installments" &&
            (canPlan ? (
              <div className="space-y-3 rounded-xl border border-brand/25 bg-brand/[0.06] p-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <CreditCard className="h-4 w-4 text-brand-light" /> خطة التقسيط والفائدة
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField label="عدد الأقساط *">
                    <Input
                      type="number"
                      min={1}
                      max={maxCount}
                      value={count}
                      onChange={(e) => setCount(e.target.value)}
                      required
                      dir="ltr"
                    />
                  </FormField>
                  <FormField label="كل كام شهر">
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={interval}
                      onChange={(e) => setInterval(e.target.value)}
                      required
                      dir="ltr"
                    />
                  </FormField>
                  <FormField label="أول قسط *">
                    <Input
                      type="date"
                      value={firstDue}
                      onChange={(e) => setFirstDue(e.target.value)}
                      required
                      dir="ltr"
                    />
                  </FormField>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label={`نسبة الفائدة % (حتى ${formatNumber(maxPct)}%)`}>
                    <Input
                      type="number"
                      min={0}
                      max={maxPct}
                      step="0.01"
                      value={pct}
                      onChange={(e) => setPct(e.target.value)}
                      dir="ltr"
                      disabled={!interestSupport}
                    />
                    {!interestSupport && (
                      <p className="text-[11px] text-warning">
                        ميزة الفائدة تحتاج تطبيق تحديث قاعدة البيانات (migration 0005).
                      </p>
                    )}
                  </FormField>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="اسم الضامن">
                      <Input value={gName} onChange={(e) => setGName(e.target.value)} />
                    </FormField>
                    <FormField label="موبايل الضامن">
                      <Input value={gPhone} onChange={(e) => setGPhone(e.target.value)} dir="ltr" />
                    </FormField>
                  </div>
                </div>
                <div className="rounded-lg bg-black/25 p-3">
                  <Row label="المبلغ الممول">{formatMoney(totals.total - deposit)}</Row>
                  <Row label={`فائدة ${formatNumber(Number(pct) || 0)}%`}>
                    {formatMoney(plan.charge)}
                  </Row>
                  <Row label="إجمالي التقسيط">{formatMoney(plan.total)}</Row>
                  <Row label={`القسط × ${formatNumber(plan.count)}`}>
                    {formatMoney(plan.per)}
                    {plan.count > 1 && ` — الأخير ${formatMoney(plan.last)}`}
                  </Row>
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                الفاتورة ستُنشأ كتقسيط، وبعدها تُكمل الإدارة أو الحسابات عقد التقسيط والفائدة من صفحة
                التقسيط.
              </p>
            ))}

          <div className="panel p-4">
            <Row label="إجمالي سعر القائمة">{formatMoney(totals.subtotal)}</Row>
            <Row label="الخصم">
              {formatMoney(totals.discount)} ({totals.discountPct.toFixed(1)}%)
            </Row>
            <Row label="إجمالي الفاتورة">{formatMoney(totals.total)}</Row>
            {deposit > 0 && <Row label="عربون مخصوم">{formatMoney(deposit)}</Row>}
            {wantsPlan && Number(pct) > 0 && (
              <>
                <Row label="فائدة التقسيط">{formatMoney(plan.charge)}</Row>
                <Row label="إجمالي التقسيط">{formatMoney(plan.total)}</Row>
              </>
            )}
            <Row label="المتبقي على العميل">
              {formatMoney(wantsPlan ? plan.total : totals.total - deposit)}
            </Row>
          </div>

          {approval.needsApproval && (
            <div className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-3">
              <div className="flex items-center gap-2 text-sm font-medium text-warning">
                <AlertTriangle className="h-4 w-4" /> {approval.reason} — الفاتورة ستنتظر موافقة
                المدير
              </div>
              <Textarea
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="سبب الخصم (مطلوب)"
                required
                rows={2}
              />
            </div>
          )}

          <Button
            disabled={
              m.isPending ||
              !customerId ||
              lines.length === 0 ||
              (wantsPlan && (plan.count < 1 || (Number(pct) > 0 && !interestSupport)))
            }
          >
            {m.isPending && <Loader2 className="animate-spin" />}{" "}
            {wantsPlan
              ? "إنشاء البيع وعقد التقسيط"
              : approval.needsApproval
                ? "إرسال للموافقة"
                : "إنشاء واعتماد الفاتورة"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DiscountLimitText() {
  const perms = usePermissions();
  const settings = settingsFromRows(useSettings().data);
  const limit = discountLimitPct(perms.roles, settings);
  return <span>{limit}% من سعر القائمة، ولا يقل السعر عن الحد الأدنى للموديل.</span>;
}

function InvoiceSheet({
  invoice: i,
  onClose,
}: {
  invoice: InvoiceRow | undefined;
  onClose: () => void;
}) {
  const perms = usePermissions();
  const staffName = useStaffName();
  const invalidate = useInvalidateSales();
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const approve = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("approve_invoice", { p_invoice_id: i!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم اعتماد الفاتورة");
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!i) return null;
  const balance = balanceOf(i);
  const cancelled = i.status === "cancelled";
  const financeCharge = Number(i.finance_charge ?? 0);
  const contractRows = i.installment_contracts;
  const contract = Array.isArray(contractRows) ? contractRows[0] : contractRows;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-xl" dir="rtl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-lime" dir="ltr">
              {i.invoice_number}
            </span>
            <InvoiceStatusBadge status={i.status} />
            {!cancelled && <DeliveryStatusBadge status={i.delivery_status} />}
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-8">
          <div className="panel p-4">
            <Row label="العميل">
              <Link
                to="/customers/$id"
                params={{ id: i.customer_id }}
                className="text-lime hover:underline"
              >
                {i.customers?.full_name}
              </Link>
            </Row>
            {i.leads && (
              <Row label="الفرصة">
                <Link
                  to="/leads/$id"
                  params={{ id: i.leads.id }}
                  className="text-lime hover:underline"
                  dir="ltr"
                >
                  {i.leads.lead_number}
                </Link>
              </Row>
            )}
            {i.reservations && (
              <Row label="من الحجز">
                <span dir="ltr">{i.reservations.reservation_number}</span>
              </Row>
            )}
            <Row label="نوع الدفع">{SALE_PAYMENT_TYPES[i.payment_type]}</Row>
            <Row label="أنشأها">
              {staffName(i.created_by)} — {formatDateTime(i.created_at)}
            </Row>
            {i.approved_by && (
              <Row label="اعتمدها">
                {staffName(i.approved_by)} — {formatDateTime(i.approved_at)}
              </Row>
            )}
            {i.approval_reason && <Row label="سبب طلب الموافقة">{i.approval_reason}</Row>}
            {i.discount_reason && <Row label="سبب الخصم">{i.discount_reason}</Row>}
            {i.cancel_reason && <Row label="سبب الإلغاء">{i.cancel_reason}</Row>}
            {i.delivered_at && (
              <Row label="التسليم">
                {staffName(i.delivered_by)} — {formatDateTime(i.delivered_at)}
              </Row>
            )}
            {i.notes && <Row label="ملاحظات">{i.notes}</Row>}
          </div>

          <div>
            <h3 className="mb-2 font-semibold">الوحدات</h3>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground">
                  <tr className="text-right">
                    <th className="p-2 font-medium">الوحدة</th>
                    <th className="p-2 font-medium">سعر القائمة</th>
                    <th className="p-2 font-medium">سعر البيع</th>
                  </tr>
                </thead>
                <tbody>
                  {i.sales_invoice_lines.map((l) => (
                    <tr key={l.id} className="border-t">
                      <td className="p-2">
                        <div>{variantLabel(l.vehicle_units?.product_variants)}</div>
                        <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {l.vehicle_units?.chassis_number} /{" "}
                          {l.vehicle_units?.engine_number ?? "—"}
                        </div>
                      </td>
                      <td className="p-2">{formatMoney(l.list_price)}</td>
                      <td className="p-2 font-medium">{formatMoney(l.unit_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel p-4">
            <Row label="إجمالي سعر القائمة">{formatMoney(i.subtotal)}</Row>
            <Row label="الخصم">{formatMoney(i.discount_amount)}</Row>
            {financeCharge > 0 && <Row label="فائدة التقسيط">{formatMoney(financeCharge)}</Row>}
            <Row label={financeCharge > 0 ? "الإجمالي شامل الفائدة" : "إجمالي الفاتورة"}>
              {formatMoney(i.total)}
            </Row>
            <Row label="عربون مخصوم">{formatMoney(i.deposit_applied)}</Row>
            <Row label="مدفوع على الفاتورة">
              {formatMoney(
                i.payments
                  .filter((p) => p.status !== "void")
                  .reduce((s, p) => s + Number(p.amount), 0),
              )}
            </Row>
            <Row label="المتبقي">
              <span className={balance > 0 ? "text-destructive" : "text-success"}>
                {formatMoney(balance)}
              </span>
            </Row>
          </div>

          {!cancelled && (
            <div className="flex flex-wrap gap-2">
              {i.status === "pending_approval" && perms.isManager && (
                <Button onClick={() => approve.mutate()} disabled={approve.isPending}>
                  <BadgeCheck /> اعتماد الخصم والفاتورة
                </Button>
              )}
              {i.payment_type === "installments" &&
                i.status === "approved" &&
                (contract ? (
                  <Button variant="outline" asChild>
                    <Link to="/installments" search={{ id: contract.id }}>
                      <CreditCard /> عرض العقد {contract.contract_number}
                    </Link>
                  </Button>
                ) : (
                  (perms.canFinance || perms.isManager) && (
                    <Button variant="outline" asChild>
                      <Link to="/installments" search={{ invoice: i.id }}>
                        <FilePlus2 /> إنشاء عقد تقسيط
                      </Link>
                    </Button>
                  )
                ))}
              {perms.canCollect && balance > 0 && (
                <Button
                  variant={i.status === "approved" ? "default" : "secondary"}
                  onClick={() => setPayOpen(true)}
                >
                  <Wallet /> تحصيل دفعة
                </Button>
              )}
              {i.status === "approved" &&
                i.delivery_status === "pending" &&
                (perms.isCrmUser || perms.canManageInventory) && (
                  <Button variant="secondary" onClick={() => setDeliverOpen(true)}>
                    <PackageCheck /> تسليم للعميل
                  </Button>
                )}
              {perms.isManager && i.delivery_status === "pending" && (
                <Button variant="outline" onClick={() => setCancelOpen(true)}>
                  <XCircle /> إلغاء الفاتورة
                </Button>
              )}
            </div>
          )}

          <div>
            <h3 className="mb-2 font-semibold">إيصالات التحصيل</h3>
            <PaymentsTable payments={i.payments} invalidate={invalidate} />
          </div>
        </div>

        <PaymentDialog
          open={payOpen}
          onOpenChange={setPayOpen}
          target={{ invoiceId: i.id, title: `تحصيل على الفاتورة ${i.invoice_number}` }}
          suggested={i.payment_type === "cash" ? balance : undefined}
          invalidate={invalidate}
        />
        <ReasonDialog
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          title="إلغاء الفاتورة"
          description="الوحدات ترجع متاحة للبيع، والحجز المرتبط يُلغى. يجب إلغاء إيصالات التحصيل أولًا."
          confirmLabel="إلغاء الفاتورة"
          onConfirm={async (reason) => {
            const { error } = await supabase.rpc("cancel_invoice", {
              p_invoice_id: i.id,
              p_reason: reason,
            });
            if (error) throw error;
            toast.success("تم إلغاء الفاتورة");
            invalidate();
          }}
        />
        <DeliveryDialog
          open={deliverOpen}
          onOpenChange={setDeliverOpen}
          invoice={i}
          balance={balance}
          invalidate={invalidate}
        />
      </SheetContent>
    </Sheet>
  );
}

function DeliveryDialog({
  open,
  onOpenChange,
  invoice,
  balance,
  invalidate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  invoice: InvoiceRow;
  balance: number;
  invalidate: () => void;
}) {
  const perms = usePermissions();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const allChecked = DELIVERY_CHECKLIST.every((c) => checked[c.key]);
  const blocked = invoice.payment_type === "cash" && balance > 0 && !perms.isManager;
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("deliver_invoice", {
        p_invoice_id: invoice.id,
        p_checklist: checked,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم تسليم الوحدات للعميل");
      invalidate();
      setChecked({});
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>قائمة تسليم {invoice.invoice_number}</DialogTitle>
          <DialogDescription>كل البنود إلزامية قبل التسليم.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {DELIVERY_CHECKLIST.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-3 text-sm">
              <Checkbox
                checked={!!checked[c.key]}
                onCheckedChange={(v) => setChecked((s) => ({ ...s, [c.key]: v === true }))}
              />
              {c.label}
            </label>
          ))}
          {invoice.payment_type === "cash" && balance > 0 && (
            <div className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm text-warning">
              متبقي {formatMoney(balance)} على فاتورة كاش.{" "}
              {perms.isManager
                ? "التسليم سيتم بموافقتك كمدير."
                : "التسليم يحتاج سداد كامل المبلغ أو موافقة مدير."}
            </div>
          )}
          <Button
            className="w-full"
            onClick={() => m.mutate()}
            disabled={!allChecked || blocked || m.isPending}
          >
            {m.isPending && <Loader2 className="animate-spin" />} تأكيد التسليم
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
