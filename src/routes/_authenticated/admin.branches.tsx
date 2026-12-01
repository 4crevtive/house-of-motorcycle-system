import { createFileRoute } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Building2, Info, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, FormField, PageHeader, StatCard, TableShell } from "@/components/app/ui";
import { formatNumber } from "@/lib/domain";
import { errorMessage, usePermissions } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/admin/branches")({
  head: () => ({
    meta: brandPageMeta(
      "الفروع",
      "هيكل الفروع والموظفون والوحدات المرتبطة بكل فرع — واجهة جاهزة بدون تفعيل تغيير الفرع.",
    ),
  }),
  component: BranchesPage,
});

type BranchRow = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  staff: number;
  units: number;
};

function countByBranch(rows: { branch_id: string | null }[]) {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.branch_id) continue;
    map.set(row.branch_id, (map.get(row.branch_id) ?? 0) + 1);
  }
  return map;
}

function useBranches() {
  return useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const [branches, profiles, units] = await Promise.all([
        supabase
          .from("branches")
          .select("id, code, name, address, phone, is_active, created_at")
          .order("code"),
        supabase.from("profiles").select("id, branch_id"),
        supabase.from("vehicle_units").select("id, branch_id"),
      ]);
      if (branches.error) throw branches.error;
      if (profiles.error) throw profiles.error;
      if (units.error) throw units.error;

      const staff = countByBranch(profiles.data ?? []);
      const vehicles = countByBranch(units.data ?? []);
      return {
        rows: (branches.data ?? []).map((b) => ({
          ...b,
          staff: staff.get(b.id) ?? 0,
          units: vehicles.get(b.id) ?? 0,
        })),
        totalStaff: profiles.data?.length ?? 0,
        totalUnits: units.data?.length ?? 0,
      };
    },
  });
}

function BranchesPage() {
  const perms = usePermissions();
  const qc = useQueryClient();
  const data = useBranches();
  const [open, setOpen] = useState(false);

  const add = useMutation({
    mutationFn: async (fd: FormData) => {
      const value = (key: string) => String(fd.get(key) || "").trim() || null;
      const code = value("code")?.toUpperCase();
      if (!code || !value("name")) throw new Error("كود الفرع واسمه مطلوبان");
      const { error } = await supabase.from("branches").insert({
        code,
        name: value("name")!,
        phone: value("phone"),
        address: value("address"),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت إضافة الفرع. لتفعيل العمل به راجع الإدارة.");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["branches"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggle = useMutation({
    mutationFn: async (v: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("branches")
        .update({ is_active: v.is_active })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم تحديث حالة الفرع");
      qc.invalidateQueries({ queryKey: ["branches"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const rows = (data.data?.rows ?? []) as BranchRow[];

  return (
    <div>
      <PageHeader
        title="الفروع"
        description={
          perms.me?.branch
            ? `فرعك الحالي: ${perms.me.branch.name} (${perms.me.branch.code})`
            : "هيكل الفروع والموظفون والوحدات المرتبطة بكل فرع"
        }
        actions={
          perms.isTopManager && (
            <Button onClick={() => setOpen(true)}>
              <Plus /> فرع جديد
            </Button>
          )
        }
      />

      <Alert className="mb-6 border-lime/30 bg-lime/5">
        <Info className="h-4 w-4 text-lime" />
        <AlertTitle>الواجهة جاهزة — تفعيل تعدد الفروع لم يتم بعد</AlertTitle>
        <AlertDescription>
          الفروع مسجّلة هنا، وكل موظف ووحدة مرتبط بفرعه. لكن تغيير الفرع النشط داخل النظام وتحويل
          المستندات والمبيعات بين الفروع غير مفعّل حاليًا. كل العمليات تُسجَّل على الفرع الرئيسي لحين
          اعتماد الإدارة.
        </AlertDescription>
      </Alert>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="إجمالي الفروع"
          value={formatNumber(rows.length)}
          icon={Building2}
          tone="lime"
        />
        <StatCard
          label="فروع نشطة"
          value={formatNumber(rows.filter((b) => b.is_active).length)}
          tone="success"
        />
        <StatCard label="الموظفون" value={formatNumber(data.data?.totalStaff ?? 0)} />
        <StatCard label="الوحدات المسجلة" value={formatNumber(data.data?.totalUnits ?? 0)} />
      </div>

      {data.isLoading ? (
        <div className="panel p-6 text-sm text-muted-foreground">جارٍ تحميل الفروع…</div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="لا توجد فروع"
          text="أضف أول فرع ليبدأ ربط الموظفين والوحدات به."
        />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">الفرع</th>
                <th className="p-3 font-medium">الكود</th>
                <th className="p-3 font-medium">الهاتف</th>
                <th className="p-3 font-medium">العنوان</th>
                <th className="p-3 font-medium">الموظفون</th>
                <th className="p-3 font-medium">الوحدات</th>
                <th className="p-3 font-medium">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="border-t">
                  <td className="p-3 font-medium">
                    {b.name}
                    {perms.me?.branch?.id === b.id && (
                      <Badge variant="lime" className="mr-2">
                        فرعك
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 ltr-nums">{b.code}</td>
                  <td className="p-3 ltr-nums">{b.phone ?? "—"}</td>
                  <td className="p-3">{b.address ?? "—"}</td>
                  <td className="p-3 ltr-nums">{formatNumber(b.staff)}</td>
                  <td className="p-3 ltr-nums">{formatNumber(b.units)}</td>
                  <td className="p-3">
                    {perms.isTopManager ? (
                      <Switch
                        checked={b.is_active}
                        disabled={toggle.isPending}
                        onCheckedChange={(v) => toggle.mutate({ id: b.id, is_active: v })}
                        aria-label={`تفعيل ${b.name}`}
                      />
                    ) : (
                      <Badge variant={b.is_active ? "success" : "muted"}>
                        {b.is_active ? "نشط" : "موقوف"}
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        إضافة فرع جديد لا تنقله للعمل تلقائيًا: ربط الموظفين والفواتير والخزائن بالفرع الجديد خطوة
        منفصلة بعد اعتماد الإدارة. الفروع تُدار من حساب المالك أو المدير العام فقط.
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>فرع جديد</DialogTitle>
            <DialogDescription>
              الكود يُستخدم داخليًا (مثال: MAIN أو ALX) ولا يمكن تكراره.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate(new FormData(e.currentTarget));
            }}
          >
            <FormField label="كود الفرع *">
              <Input name="code" required dir="ltr" placeholder="MAIN" />
            </FormField>
            <FormField label="اسم الفرع *">
              <Input name="name" required placeholder="فرع الإسكندرية" />
            </FormField>
            <FormField label="الهاتف">
              <Input name="phone" dir="ltr" />
            </FormField>
            <FormField label="العنوان">
              <Input name="address" />
            </FormField>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                إلغاء
              </Button>
              <Button disabled={add.isPending}>حفظ</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
