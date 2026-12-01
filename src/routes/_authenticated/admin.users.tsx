import { createFileRoute } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ShieldCheck, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, TableShell } from "@/components/app/ui";
import { CreateUserDialog } from "@/components/app/CreateUserDialog";
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/domain";
import { errorMessage, usePermissions, useStaff } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({
    meta: brandPageMeta(
      "المستخدمون والصلاحيات",
      "إدارة أدوار الموظفين وصلاحياتهم وحالة تفعيل الحساب.",
    ),
  }),
  component: UsersPage,
});

const ROLE_SCOPE: Record<AppRole, string> = {
  owner: "كل الأقسام + تعيين الصلاحيات",
  general_manager: "كل العملاء والمخزون، المالية حسب التفويض",
  sales_manager: "كل الفرص، التحويل بين الموظفين",
  moderator: "العملاء المسندون له فقط، بدون تكلفة أو أرباح",
  sales: "الفرص المسندة والتوفر والسعر، بدون تكلفة",
  inventory_manager: "استلام وفحص ونقل الوحدات والتكاليف",
  accountant: "التكاليف والماليات",
  collections: "التحصيل والأقساط (مرحلة لاحقة)",
  viewer: "قراءة فقط",
};

function UsersPage() {
  const perms = usePermissions();
  const staff = useStaff();
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const toggleRole = useMutation({
    mutationFn: async (v: { userId: string; role: AppRole; on: boolean }) => {
      if (v.on) {
        const { error } = await supabase
          .from("user_roles")
          .insert({ user_id: v.userId, role: v.role, assigned_by: perms.me!.id });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", v.userId)
          .eq("role", v.role);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("تم تحديث الصلاحيات");
      qc.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggleActive = useMutation({
    mutationFn: async (v: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: v.is_active })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم التحديث");
      qc.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="المستخدمون والصلاحيات"
        description={
          perms.isTopManager
            ? "أضف حساب موظف جديد مباشرة من هنا، وحدد له الدور والفرع، ثم فعّل أو أوقف حسابه في أي وقت."
            : "عرض فقط — إضافة الحسابات وتعديل الصلاحيات للمالك أو المدير العام."
        }
        actions={
          perms.isTopManager && (
            <Button onClick={() => setCreateOpen(true)}>
              <UserPlus /> إضافة مستخدم
            </Button>
          )
        }
      />
      {staff.isLoading ? (
        <Skeleton className="h-72" />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">الموظف</th>
                <th className="p-3 font-medium">الأدوار</th>
                <th className="p-3 font-medium">نشط</th>
              </tr>
            </thead>
            <tbody>
              {(staff.data ?? []).map((s) => (
                <tr key={s.id} className="border-t align-top">
                  <td className="p-3">
                    <div className="font-medium">{s.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground" dir="ltr">
                      {s.email}
                    </div>
                    {s.roles.length === 0 && (
                      <Badge variant="warning" className="mt-1">
                        بانتظار التفعيل
                      </Badge>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_ROLES.map((r) => {
                        const on = s.roles.includes(r);
                        const locked = !perms.isOwner || (r === "owner" && s.id === perms.me?.id);
                        return (
                          <button
                            key={r}
                            title={ROLE_SCOPE[r]}
                            disabled={locked || toggleRole.isPending}
                            onClick={() => toggleRole.mutate({ userId: s.id, role: r, on: !on })}
                            className="disabled:cursor-not-allowed"
                          >
                            <Badge
                              variant={on ? "lime" : "muted"}
                              className={on ? "" : "opacity-60 hover:opacity-100"}
                            >
                              {ROLE_LABELS[r]}
                            </Badge>
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="p-3">
                    <Switch
                      checked={s.is_active}
                      disabled={!perms.isOwner || s.id === perms.me?.id}
                      onCheckedChange={(v) => toggleActive.mutate({ id: s.id, is_active: v })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <div className="mt-6 panel p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold">
          <ShieldCheck className="h-4 w-4 text-lime" /> حدود كل دور
        </h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {ALL_ROLES.map((r) => (
            <li key={r}>
              <span className="font-medium">{ROLE_LABELS[r]}:</span>{" "}
              <span className="text-muted-foreground">{ROLE_SCOPE[r]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          الصلاحيات مطبقة على مستوى قاعدة البيانات نفسها، وليس مجرد إخفاء أزرار. إيقاف الموظف يمنعه
          فورًا حتى لو كانت جلسته مفتوحة.
        </p>
      </div>

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
