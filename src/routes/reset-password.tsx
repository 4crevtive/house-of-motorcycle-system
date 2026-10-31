import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "تعيين كلمة مرور جديدة — العامرية موتو" },
      { name: "description", content: "تعيين كلمة مرور جديدة لحساب موظف العامرية موتو." },
      { property: "og:title", content: "تعيين كلمة مرور جديدة — العامرية موتو" },
      { property: "og:description", content: "تعيين كلمة مرور جديدة لحساب موظف العامرية موتو." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success("تم تحديث كلمة المرور");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={onSubmit} className="panel w-full max-w-sm space-y-4 p-6">
        <h1 className="text-xl font-bold">كلمة مرور جديدة</h1>
        <div className="space-y-1.5">
          <Label htmlFor="password">كلمة المرور</Label>
          <Input id="password" name="password" type="password" minLength={8} required dir="ltr" />
        </div>
        <Button className="w-full" disabled={loading}>حفظ</Button>
      </form>
    </div>
  );
}
