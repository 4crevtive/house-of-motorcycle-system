import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, ClipboardCheck, Landmark, Loader2, MinusCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, FormField, NativeSelect, PageHeader, StatCard } from "@/components/app/ui";
import { PaymentsTable, SimpleTable, downloadCsv } from "@/components/app/sales-ui";
import {
  CASHBOX_TYPES,
  CASH_MOVEMENT_KINDS,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  cairoToday,
  formatDateTime,
  formatMoney,
  toCsv,
} from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({
    meta: [
      { title: "الخزائن والمصروفات — العامرية موتو" },
      { name: "description", content: "أرصدة الخزائن، المصروفات، التحويلات، جرد الشيفت ومراجعة التحصيل." },
    ],
  }),
  component: FinancePage,
});

type Box = { id: string; name: string; box_type: string; methods: string[]; collected: number; moved_in: number; moved_out: number; balance: number };

export function useCashboxes(enabled = true) {
  return useQuery({
    queryKey: ["cashboxes"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("cashbox_summary");
      if (error) throw error;
      return (data as unknown as Box[]) ?? [];
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["cashboxes"] });
    qc.invalidateQueries({ queryKey: ["cash-movements"] });
    qc.invalidateQueries({ queryKey: ["cash-counts"] });
    qc.invalidateQueries({ queryKey: ["pending-payments"] });
    qc.invalidateQueries({ queryKey: ["payments-today"] });
    qc.invalidateQueries({ queryKey: ["reservations"] });
    qc.invalidateQueries({ queryKey: ["invoices"] });
    qc.invalidateQueries({ queryKey: ["installments"] });
  };
}

function FinancePage() {
  const perms = usePermissions();
  const staffName = useStaffName();
  const boxes = useCashboxes(perms.canFinance);
  const invalidate = useInvalidate();
  const [dialog, setDialog] = useState<"move" | "transfer" | "count" | null>(null);

  const movements = useQuery({
    queryKey: ["cash-movements"],
    enabled: perms.canFinance,
    queryFn: async () => {
      const { data, error } = await supabase.from("cash_movements").select("*, cashboxes(name)").order("occurred_at", { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });
  const counts = useQuery({
    queryKey: ["cash-counts"],
    enabled: perms.canFinance,
    queryFn: async () => {
      const { data, error } = await supabase.from("cash_counts").select("*, cashboxes(name)").order("counted_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });
  const pending = useQuery({
    queryKey: ["pending-payments"],
    enabled: perms.canFinance,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payments")
        .select("id, receipt_number, amount, method, reference, status, received_at, received_by, void_reason, customers(full_name)")
        .eq("status", "pending_verification")
        .order("received_at");
      if (error) throw error;
      return data;
    },
  });
  const today = useQuery({
    queryKey: ["payments-today"],
    enabled: perms.canFinance,
    queryFn: async () => {
      const start = new Date(cairoToday() + "T00:00:00+02:00").toISOString();
      const { data, error } = await supabase.from("payments").select("amount, method, status, kind").gte("received_at", start).neq("status", "void");
      if (error) throw error;
      return data;
    },
  });

  if (!perms.canFinance) return <EmptyState icon={Landmark} title="للمالك والمدير العام والمحاسب فقط" />;

  const total = (boxes.data ?? []).reduce((s, b) => s + Number(b.balance), 0);
  const todayByMethod = Object.keys(PAYMENT_METHODS).map((m) => ({
    m,
    amount: (today.data ?? []).filter((p) => p.method === m).reduce((s, p) => s + Number(p.amount), 0),
  }));
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthExpenses = (movements.data ?? [])
    .filter((m) => m.kind === "expense" && new Date(m.occurred_at) >= monthStart)
    .reduce((s, m) => s + Number(m.amount), 0);

  return (
    <div>
      <PageHeader
        title="الخزائن والمصروفات"
        description="رصيد كل خزينة = التحصيل المراجَع بطرق الدفع المرتبطة بها + الإيداعات − المصروفات والتحويلات."
        actions={
          <>
            <Button onClick={() => setDialog("move")}>
              <MinusCircle /> مصروف / حركة
            </Button>
            <Button variant="secondary" onClick={() => setDialog("transfer")}>
              <ArrowLeftRight /> تحويل
            </Button>
            <Button variant="outline" onClick={() => setDialog("count")}>
              <ClipboardCheck /> جرد وإقفال شيفت
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {boxes.isLoading ? (
          <Skeleton className="h-28 sm:col-span-2 xl:col-span-4" />
        ) : (
          <>
            {(boxes.data ?? []).map((b) => (
              <StatCard key={b.id} label={b.name} value={formatMoney(b.balance)} hint={`${CASHBOX_TYPES[b.box_type]} — ${b.methods.map((m) => PAYMENT_METHODS[m]).join("، ")}`} />
            ))}
            <StatCard label="إجمالي الأرصدة" value={formatMoney(total)} tone="lime" icon={Landmark} hint={`مصروفات الشهر ${formatMoney(monthExpenses)}`} />
          </>
        )}
      </div>

      <Tabs defaultValue="pending" dir="rtl">
        <TabsList>
          <TabsTrigger value="pending">بانتظار المراجعة ({pending.data?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="today">تحصيل اليوم</TabsTrigger>
          <TabsTrigger value="movements">الحركات</TabsTrigger>
          <TabsTrigger value="counts">الجرد</TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="mt-4">
          {pending.data && pending.data.length === 0 ? (
            <EmptyState icon={ClipboardCheck} title="كل الإيصالات مراجَعة" />
          ) : (
            <PaymentsTable payments={pending.data ?? []} invalidate={invalidate} />
          )}
        </TabsContent>
        <TabsContent value="today" className="mt-4">
          <SimpleTable headers={["طريقة الدفع", "المحصل اليوم"]}>
            {todayByMethod.map((r) => (
              <tr key={r.m} className="border-t">
                <td className="p-3">{PAYMENT_METHODS[r.m]}</td>
                <td className="p-3 font-medium">{formatMoney(r.amount)}</td>
              </tr>
            ))}
            <tr className="border-t font-bold">
              <td className="p-3">الإجمالي</td>
              <td className="p-3 text-lime">{formatMoney(todayByMethod.reduce((s, r) => s + r.amount, 0))}</td>
            </tr>
          </SimpleTable>
        </TabsContent>
        <TabsContent value="movements" className="mt-4 space-y-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              downloadCsv(
                "cash-movements.csv",
                toCsv(
                  ["التاريخ", "الخزينة", "النوع", "البند", "داخل", "خارج", "ملاحظات", "بواسطة"],
                  (movements.data ?? []).map((m) => [
                    formatDateTime(m.occurred_at),
                    m.cashboxes?.name,
                    CASH_MOVEMENT_KINDS[m.kind],
                    m.category,
                    m.direction === "in" ? m.amount : "",
                    m.direction === "out" ? m.amount : "",
                    m.notes,
                    staffName(m.created_by),
                  ]),
                ),
              )
            }
          >
            تصدير CSV
          </Button>
          <SimpleTable headers={["التاريخ", "الخزينة", "النوع", "البند", "المبلغ", "ملاحظات", "بواسطة"]}>
            {(movements.data ?? []).map((m) => (
              <tr key={m.id} className="border-t">
                <td className="p-3 text-xs">{formatDateTime(m.occurred_at)}</td>
                <td className="p-3">{m.cashboxes?.name}</td>
                <td className="p-3">{CASH_MOVEMENT_KINDS[m.kind]}</td>
                <td className="p-3">{m.category ?? "—"}</td>
                <td className={m.direction === "in" ? "p-3 font-medium text-success" : "p-3 font-medium text-destructive"}>
                  {m.direction === "in" ? "+" : "−"} {formatMoney(m.amount)}
                </td>
                <td className="p-3 text-xs">{m.notes ?? "—"}</td>
                <td className="p-3 text-xs">{staffName(m.created_by)}</td>
              </tr>
            ))}
          </SimpleTable>
        </TabsContent>
        <TabsContent value="counts" className="mt-4">
          <SimpleTable headers={["التاريخ", "الخزينة", "المتوقع", "الفعلي", "الفرق", "ملاحظات", "بواسطة"]}>
            {(counts.data ?? []).map((c) => (
              <tr key={c.id} className="border-t">
                <td className="p-3 text-xs">{formatDateTime(c.counted_at)}</td>
                <td className="p-3">{c.cashboxes?.name}</td>
                <td className="p-3">{formatMoney(c.expected)}</td>
                <td className="p-3">{formatMoney(c.counted)}</td>
                <td className={Number(c.difference) === 0 ? "p-3 text-success" : "p-3 text-destructive"}>{formatMoney(c.difference)}</td>
                <td className="p-3 text-xs">{c.notes ?? "—"}</td>
                <td className="p-3 text-xs">{staffName(c.counted_by)}</td>
              </tr>
            ))}
          </SimpleTable>
        </TabsContent>
      </Tabs>

      {dialog && <FinanceDialog kind={dialog} boxes={boxes.data ?? []} onClose={() => setDialog(null)} invalidate={invalidate} />}
    </div>
  );
}

function FinanceDialog({ kind, boxes, onClose, invalidate }: { kind: "move" | "transfer" | "count"; boxes: Box[]; onClose: () => void; invalidate: () => void }) {
  const [moveKind, setMoveKind] = useState("expense");
  const [boxId, setBoxId] = useState(boxes[0]?.id ?? "");
  const box = boxes.find((b) => b.id === boxId);
  const m = useMutation({
    mutationFn: async (fd: FormData) => {
      const amount = Number(fd.get("amount"));
      const notes = String(fd.get("notes") || "");
      if (kind === "move") {
        const { error } = await supabase.rpc("add_cash_movement", {
          p_cashbox_id: boxId,
          p_direction: moveKind === "owner_deposit" ? "in" : "out",
          p_amount: amount,
          p_kind: moveKind,
          p_category: String(fd.get("category") || ""),
          p_notes: notes,
        });
        if (error) throw error;
      } else if (kind === "transfer") {
        const { error } = await supabase.rpc("transfer_cash", { p_from: boxId, p_to: String(fd.get("to")), p_amount: amount, p_notes: notes });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("close_cash_count", { p_cashbox_id: boxId, p_counted: amount, p_notes: notes });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("تم الحفظ");
      invalidate();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const title = { move: "مصروف أو حركة على خزينة", transfer: "تحويل بين الخزائن", count: "جرد الخزينة وإقفال الشيفت" }[kind];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {kind === "count" ? "أي فرق بين الرصيد المتوقع والفعلي يُسجَّل كتسوية بسببه." : "كل حركة تُسجَّل في السجل ولا يمكن حذفها."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate(new FormData(e.currentTarget));
          }}
        >
          <FormField label={kind === "transfer" ? "من خزينة" : "الخزينة"}>
            <NativeSelect value={boxId} onChange={(e) => setBoxId(e.target.value)}>
              {boxes.map((b) => (
                <option key={b.id} value={b.id}>{b.name} — {formatMoney(b.balance)}</option>
              ))}
            </NativeSelect>
          </FormField>
          {kind === "transfer" && (
            <FormField label="إلى خزينة">
              <NativeSelect name="to" required>
                {boxes.filter((b) => b.id !== boxId).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </NativeSelect>
            </FormField>
          )}
          {kind === "move" && (
            <>
              <FormField label="نوع الحركة">
                <NativeSelect value={moveKind} onChange={(e) => setMoveKind(e.target.value)}>
                  {["expense", "supplier_payment", "owner_draw", "owner_deposit"].map((k) => (
                    <option key={k} value={k}>{CASH_MOVEMENT_KINDS[k]}</option>
                  ))}
                </NativeSelect>
              </FormField>
              {moveKind === "expense" && (
                <FormField label="بند المصروف">
                  <NativeSelect name="category">
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </NativeSelect>
                </FormField>
              )}
            </>
          )}
          {kind === "count" && box && <p className="text-sm text-muted-foreground">الرصيد المتوقع حسب النظام: {formatMoney(box.balance)}</p>}
          <FormField label={kind === "count" ? "المبلغ الفعلي بعد العد *" : "المبلغ *"}>
            <Input name="amount" type="number" min={kind === "count" ? 0 : 1} step="any" required dir="ltr" />
          </FormField>
          <FormField label={kind === "count" ? "ملاحظات (إلزامية لو فيه فرق)" : "ملاحظات"}>
            <Textarea name="notes" rows={2} />
          </FormField>
          <Button disabled={m.isPending || !boxId}>
            {m.isPending && <Loader2 className="animate-spin" />} حفظ
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
