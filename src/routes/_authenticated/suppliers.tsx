import { createFileRoute } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, FormField, PageHeader, TableShell } from "@/components/app/ui";
import { errorMessage, usePermissions } from "@/lib/session";
import { useSuppliers } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/suppliers")({
  head: () => ({
    meta: brandPageMeta("الموردون", "الموردون وبيانات التواصل — يتم إيقاف المورد بدل حذفه."),
  }),
  component: SuppliersPage,
});

function SuppliersPage() {
  const perms = usePermissions();
  const suppliers = useSuppliers();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const add = useMutation({
    mutationFn: async (fd: FormData) => {
      const s = (k: string) => String(fd.get(k) || "").trim() || null;
      const { error } = await supabase
        .from("suppliers")
        .insert({
          name: s("name")!,
          phone: s("phone"),
          tax_reference: s("tax_reference"),
          address: s("address"),
          notes: s("notes"),
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت إضافة المورد");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggle = useMutation({
    mutationFn: async (v: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("suppliers")
        .update({ is_active: v.is_active })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["suppliers"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="الموردون"
        description="المورد لا يُحذف إذا كان له تاريخ — يتم إيقافه فقط"
        actions={
          perms.canManageInventory && (
            <Button onClick={() => setOpen(true)}>
              <Plus /> مورد جديد
            </Button>
          )
        }
      />
      {!suppliers.data?.length ? (
        <EmptyState icon={Truck} title="لا يوجد موردون" />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">المورد</th>
                <th className="p-3 font-medium">الهاتف</th>
                <th className="p-3 font-medium">السجل الضريبي</th>
                <th className="p-3 font-medium">العنوان</th>
                <th className="p-3 font-medium">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.data.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-3 font-medium">{s.name}</td>
                  <td className="p-3 ltr-nums">{s.phone ?? "—"}</td>
                  <td className="p-3 ltr-nums">{s.tax_reference ?? "—"}</td>
                  <td className="p-3">{s.address ?? "—"}</td>
                  <td className="p-3">
                    {perms.canManageInventory ? (
                      <button onClick={() => toggle.mutate({ id: s.id, is_active: !s.is_active })}>
                        <Badge variant={s.is_active ? "success" : "muted"}>
                          {s.is_active ? "نشط" : "موقوف"}
                        </Badge>
                      </button>
                    ) : (
                      <Badge variant={s.is_active ? "success" : "muted"}>
                        {s.is_active ? "نشط" : "موقوف"}
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>مورد جديد</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate(new FormData(e.currentTarget));
            }}
          >
            <FormField label="اسم المورد *" className="sm:col-span-2">
              <Input name="name" required />
            </FormField>
            <FormField label="الهاتف">
              <Input name="phone" dir="ltr" />
            </FormField>
            <FormField label="السجل الضريبي">
              <Input name="tax_reference" dir="ltr" />
            </FormField>
            <FormField label="العنوان" className="sm:col-span-2">
              <Input name="address" />
            </FormField>
            <FormField label="ملاحظات" className="sm:col-span-2">
              <Input name="notes" />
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
