import { createFileRoute } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Tags, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, FormField, NativeSelect, PageHeader, TableShell } from "@/components/app/ui";
import { CATEGORIES, formatMoney } from "@/lib/domain";
import { errorMessage, usePermissions } from "@/lib/session";
import { useVariants } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/catalog")({
  head: () => ({
    meta: brandPageMeta(
      "الكتالوج والأسعار",
      "الماركات والموديلات والإصدارات وأسعار البيع وحدودها.",
    ),
  }),
  component: CatalogPage,
});

function useBrands() {
  return useQuery({
    queryKey: ["brands"],
    queryFn: async () => {
      const { data, error } = await supabase.from("brands").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
}
function useModels() {
  return useQuery({
    queryKey: ["models"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_models")
        .select("*, brands(name)")
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}

type DialogKind = null | "brand" | "model" | "variant" | { editVariant: string };

function CatalogPage() {
  const perms = usePermissions();
  const brands = useBrands();
  const models = useModels();
  const variants = useVariants();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<DialogKind>(null);
  const can = perms.canManageInventory;

  const save = useMutation({
    mutationFn: async ({ kind, fd }: { kind: DialogKind; fd: FormData }) => {
      const s = (k: string) => String(fd.get(k) || "").trim();
      const n = (k: string) => (s(k) ? Number(s(k)) : null);
      if (kind === "brand") {
        const { error } = await supabase
          .from("brands")
          .insert({ name: s("name"), code: s("code").toUpperCase() });
        if (error) throw error;
      } else if (kind === "model") {
        const { error } = await supabase.from("product_models").insert({
          brand_id: s("brand_id"),
          name: s("name"),
          category: s("category"),
          model_year: n("model_year"),
          engine_cc: n("engine_cc"),
          description: s("description") || null,
        });
        if (error) throw error;
      } else if (kind === "variant") {
        const { error } = await supabase.from("product_variants").insert({
          product_model_id: s("model_id"),
          variant_code: s("variant_code").toUpperCase(),
          color: s("color") || null,
          edition: s("edition") || null,
          sale_price: n("sale_price"),
          minimum_sale_price: n("minimum_sale_price"),
        });
        if (error) throw error;
      } else if (kind && typeof kind === "object") {
        const { error } = await supabase
          .from("product_variants")
          .update({
            sale_price: n("sale_price"),
            minimum_sale_price: n("minimum_sale_price"),
            is_active: fd.get("is_active") === "on",
          })
          .eq("id", kind.editVariant);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("تم الحفظ");
      qc.invalidateQueries({ queryKey: ["brands"] });
      qc.invalidateQueries({ queryKey: ["models"] });
      qc.invalidateQueries({ queryKey: ["variants"] });
      setDialog(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const editing =
    dialog && typeof dialog === "object"
      ? variants.data?.find((v) => v.id === dialog.editVariant)
      : null;

  return (
    <div>
      <PageHeader
        title="الكتالوج والأسعار"
        description="البراند ← الموديل ← الإصدار/اللون ← الوحدات الفعلية"
      />
      <Tabs defaultValue="variants" dir="rtl">
        <TabsList>
          <TabsTrigger value="variants">الإصدارات والأسعار</TabsTrigger>
          <TabsTrigger value="models">الموديلات</TabsTrigger>
          <TabsTrigger value="brands">البراندات</TabsTrigger>
        </TabsList>

        <TabsContent value="variants" className="mt-4">
          {can && (
            <Button
              className="mb-4"
              onClick={() => setDialog("variant")}
              disabled={!models.data?.length}
            >
              <Plus /> إصدار جديد
            </Button>
          )}
          {!variants.data?.length ? (
            <EmptyState
              icon={Tags}
              title="لا توجد إصدارات"
              text="أضف براند ثم موديل ثم الإصدار/اللون بسعره."
            />
          ) : (
            <TableShell>
              <table className="w-full text-sm">
                <thead className="text-muted-foreground">
                  <tr className="text-right">
                    <th className="p-3 font-medium">الكود</th>
                    <th className="p-3 font-medium">البراند</th>
                    <th className="p-3 font-medium">الموديل</th>
                    <th className="p-3 font-medium">الفئة</th>
                    <th className="p-3 font-medium">اللون</th>
                    <th className="p-3 font-medium">سعر البيع</th>
                    <th className="p-3 font-medium">الحد الأدنى</th>
                    <th className="p-3 font-medium">الحالة</th>
                    {can && <th />}
                  </tr>
                </thead>
                <tbody>
                  {variants.data.map((v) => (
                    <tr key={v.id} className="border-t">
                      <td className="p-3 font-mono text-xs" dir="ltr">
                        {v.variant_code}
                      </td>
                      <td className="p-3">{v.product_models?.brands?.name}</td>
                      <td className="p-3 font-medium">
                        {v.product_models?.name} {v.product_models?.model_year}
                      </td>
                      <td className="p-3">{CATEGORIES[v.product_models?.category ?? ""]}</td>
                      <td className="p-3">{v.color ?? "—"}</td>
                      <td className="p-3 text-lime">{formatMoney(v.sale_price)}</td>
                      <td className="p-3">{formatMoney(v.minimum_sale_price)}</td>
                      <td className="p-3">
                        <Badge variant={v.is_active ? "success" : "muted"}>
                          {v.is_active ? "نشط" : "موقوف"}
                        </Badge>
                      </td>
                      {can && (
                        <td className="p-3">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => setDialog({ editVariant: v.id })}
                            aria-label="تعديل"
                          >
                            <Pencil />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
          )}
        </TabsContent>

        <TabsContent value="models" className="mt-4">
          {can && (
            <Button
              className="mb-4"
              onClick={() => setDialog("model")}
              disabled={!brands.data?.length}
            >
              <Plus /> موديل جديد
            </Button>
          )}
          <TableShell>
            <table className="w-full text-sm">
              <thead className="text-muted-foreground">
                <tr className="text-right">
                  <th className="p-3 font-medium">الموديل</th>
                  <th className="p-3 font-medium">البراند</th>
                  <th className="p-3 font-medium">الفئة</th>
                  <th className="p-3 font-medium">السنة</th>
                  <th className="p-3 font-medium">CC</th>
                  <th className="p-3 font-medium">وصف</th>
                </tr>
              </thead>
              <tbody>
                {(models.data ?? []).map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="p-3 font-medium">{m.name}</td>
                    <td className="p-3">{m.brands?.name}</td>
                    <td className="p-3">{CATEGORIES[m.category]}</td>
                    <td className="p-3 ltr-nums">{m.model_year ?? "—"}</td>
                    <td className="p-3 ltr-nums">{m.engine_cc ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{m.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
        </TabsContent>

        <TabsContent value="brands" className="mt-4">
          {can && (
            <Button className="mb-4" onClick={() => setDialog("brand")}>
              <Plus /> براند جديد
            </Button>
          )}
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(brands.data ?? []).map((b) => (
              <div key={b.id} className="panel p-4">
                <div className="font-display text-lg font-bold">{b.name}</div>
                <div className="font-mono text-xs text-muted-foreground" dir="ltr">
                  {b.code}
                </div>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {dialog === "brand"
                ? "براند جديد"
                : dialog === "model"
                  ? "موديل جديد"
                  : dialog === "variant"
                    ? "إصدار / لون جديد"
                    : "تعديل السعر"}
            </DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ kind: dialog, fd: new FormData(e.currentTarget) });
            }}
          >
            {dialog === "brand" && (
              <>
                <FormField label="اسم البراند *">
                  <Input name="name" required />
                </FormField>
                <FormField label="الكود *">
                  <Input name="code" required dir="ltr" placeholder="CMG" />
                </FormField>
              </>
            )}
            {dialog === "model" && (
              <>
                <FormField label="البراند *">
                  <NativeSelect name="brand_id" required>
                    {(brands.data ?? []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField label="اسم الموديل *">
                  <Input name="name" required />
                </FormField>
                <FormField label="الفئة *">
                  <NativeSelect name="category" required>
                    {Object.entries(CATEGORIES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField label="سنة الموديل">
                  <Input name="model_year" type="number" dir="ltr" />
                </FormField>
                <FormField label="سعة الموتور (CC)">
                  <Input name="engine_cc" type="number" dir="ltr" />
                </FormField>
                <FormField label="وصف / مواصفات" className="sm:col-span-2">
                  <Input name="description" />
                </FormField>
              </>
            )}
            {dialog === "variant" && (
              <>
                <FormField label="الموديل *" className="sm:col-span-2">
                  <NativeSelect name="model_id" required>
                    {(models.data ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.brands?.name} • {m.name}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField label="كود الإصدار *">
                  <Input name="variant_code" required dir="ltr" />
                </FormField>
                <FormField label="اللون">
                  <Input name="color" />
                </FormField>
                <FormField label="الإصدار">
                  <Input name="edition" />
                </FormField>
                <div />
                <FormField label="سعر البيع (ج.م)">
                  <Input name="sale_price" type="number" min={0} dir="ltr" />
                </FormField>
                <FormField label="الحد الأدنى لسعر البيع">
                  <Input name="minimum_sale_price" type="number" min={0} dir="ltr" />
                </FormField>
              </>
            )}
            {editing && (
              <>
                <FormField label="سعر البيع (ج.م)">
                  <Input
                    name="sale_price"
                    type="number"
                    min={0}
                    dir="ltr"
                    defaultValue={editing.sale_price ?? ""}
                  />
                </FormField>
                <FormField label="الحد الأدنى لسعر البيع">
                  <Input
                    name="minimum_sale_price"
                    type="number"
                    min={0}
                    dir="ltr"
                    defaultValue={editing.minimum_sale_price ?? ""}
                  />
                </FormField>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    name="is_active"
                    defaultChecked={editing.is_active}
                    className="accent-[var(--brand)]"
                  />{" "}
                  الإصدار نشط
                </label>
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  كل تغيير في السعر يُحفظ في سجل الأسعار التاريخي.
                </p>
              </>
            )}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setDialog(null)}>
                إلغاء
              </Button>
              <Button disabled={save.isPending}>حفظ</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
