import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import logo from "@/assets/amiriya-logo.png.asset.json";
import cover from "@/assets/amiriya-cover.png.asset.json";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "تسجيل الدخول — العامرية موتو" },
      { name: "description", content: "تسجيل دخول موظفي العامرية موتو إلى نظام الإدارة." },
      { property: "og:title", content: "تسجيل الدخول — العامرية موتو" },
      { property: "og:description", content: "تسجيل دخول موظفي العامرية موتو إلى نظام الإدارة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");

  async function onSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    const email = String(fd.get("email"));
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: String(fd.get("password")),
    });
    setLoading(false);
    if (error) {
      if (error.code === "email_not_confirmed") {
        toast.error("لم يتم تأكيد البريد بعد. افتح رسالة التأكيد في بريدك (راجع الـ Spam).", {
          duration: 12000,
          action: {
            label: "إعادة إرسال",
            onClick: async () => {
              const { error: e2 } = await supabase.auth.resend({
                type: "signup",
                email,
                options: { emailRedirectTo: window.location.origin + "/dashboard" },
              });
              if (e2) toast.error(e2.message);
              else toast.success("تم إرسال رسالة تأكيد جديدة إلى بريدك.");
            },
          },
        });
        return;
      }
      toast.error("البريد أو كلمة المرور غير صحيحة");
      return;
    }
    navigate({ to: "/dashboard" });
  }

  async function onSignUp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: String(fd.get("email")),
      password: String(fd.get("password")),
      options: {
        emailRedirectTo: window.location.origin + "/dashboard",
        data: { full_name: String(fd.get("full_name")) },
      },
    });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success("تم إنشاء الحساب. افتح بريدك لتأكيد الحساب ثم سجل الدخول.");
    setMode("signin");
  }

  async function onForgot(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(String(fd.get("email")), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success("أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك.");
    setMode("signin");
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <img src={logo.url} alt="العامرية موتو" className="mx-auto h-28 w-28 rounded-xl object-cover" />
          <h1 className="mt-4 text-center text-2xl font-bold">نظام إدارة العامرية موتو</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">خاص بموظفي المعرض</p>

          <div className="panel mt-8 p-6">
            {mode === "forgot" ? (
              <form onSubmit={onForgot} className="space-y-4">
                <h2 className="font-semibold">استعادة كلمة المرور</h2>
                <Field name="email" label="البريد الإلكتروني" type="email" />
                <Button className="w-full" disabled={loading}>
                  {loading && <Loader2 className="animate-spin" />} إرسال الرابط
                </Button>
                <Button type="button" variant="link" className="w-full" onClick={() => setMode("signin")}>
                  رجوع لتسجيل الدخول
                </Button>
              </form>
            ) : (
              <Tabs value={mode} onValueChange={(v) => setMode(v as "signin" | "signup")} dir="rtl">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="signin">تسجيل الدخول</TabsTrigger>
                  <TabsTrigger value="signup">حساب موظف جديد</TabsTrigger>
                </TabsList>
                <TabsContent value="signin">
                  <form onSubmit={onSignIn} className="mt-4 space-y-4">
                    <Field name="email" label="البريد الإلكتروني" type="email" />
                    <Field name="password" label="كلمة المرور" type="password" />
                    <Button className="w-full" disabled={loading}>
                      {loading && <Loader2 className="animate-spin" />} دخول
                    </Button>
                    <Button type="button" variant="link" className="w-full" onClick={() => setMode("forgot")}>
                      نسيت كلمة المرور؟
                    </Button>
                  </form>
                </TabsContent>
                <TabsContent value="signup">
                  <form onSubmit={onSignUp} className="mt-4 space-y-4">
                    <Field name="full_name" label="الاسم الكامل" />
                    <Field name="email" label="البريد الإلكتروني" type="email" />
                    <Field name="password" label="كلمة المرور" type="password" minLength={8} />
                    <Button className="w-full" disabled={loading}>
                      {loading && <Loader2 className="animate-spin" />} إنشاء الحساب
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      بعد التأكيد، يقوم المالك بتحديد دورك وصلاحياتك قبل استخدام النظام.
                    </p>
                  </form>
                </TabsContent>
              </Tabs>
            )}
          </div>
        </div>
      </div>
      <div className="relative hidden lg:block">
        <img src={cover.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-l from-transparent to-background" />
      </div>
    </div>
  );
}

function Field({ name, label, type = "text", minLength }: { name: string; label: string; type?: string; minLength?: number }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required minLength={minLength} dir={type === "email" || type === "password" ? "ltr" : undefined} />
    </div>
  );
}
