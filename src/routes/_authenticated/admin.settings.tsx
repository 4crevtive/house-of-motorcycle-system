import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Settings2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/app/ui";
import { formatDateTime } from "@/lib/domain";
import { errorMessage, usePermissions, useStaffName } from "@/lib/session";
import { useSettings } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "إعدادات البيع — العامرية موتو" },
      { name: "description", content: "الحد الأدنى للعربون ومدة الحجز وحدود الخصم لكل دور." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const perms = usePermissions();
  const settings = useSettings();
  const staffName = useStaffName();
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: number }) => {
      const { error } = await supabase.from("app_settings").update({ value }).eq("key", key);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم حفظ الإعداد");
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!perms.isTopManager) return <EmptyState icon={Settings2} title="للمالك والمدير العام فقط" />;

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="إعدادات البيع والحجز"
        description="قيم مبدئية لحين قرار الإدارة النهائي. أي تغيير يُطبَّق فورًا على الحجوزات والفواتير الجديدة ويُسجَّل في سجل التدقيق."
      />
      {settings.isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="panel divide-y">
          {settings.data?.map((s) => (
            <form
              key={s.key}
              className="flex flex-wrap items-end justify-between gap-3 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                const v = Number(new FormData(e.currentTarget).get("value"));
                save.mutate({ key: s.key, value: v });
              }}
            >
              <div>
                <div className="font-medium">{s.label}</div>
                <div className="text-[11px] text-muted-foreground">
                  {s.updated_by ? `آخر تعديل: ${staffName(s.updated_by)} — ${formatDateTime(s.updated_at)}` : "قيمة مبدئية"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Input name="value" type="number" min={0} step="any" defaultValue={s.value} className="w-32" dir="ltr" required />
                <Button size="sm" variant="outline" disabled={save.isPending}>
                  {save.isPending && save.variables?.key === s.key && <Loader2 className="animate-spin" />} حفظ
                </Button>
              </div>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
