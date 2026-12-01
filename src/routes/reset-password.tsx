import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logo from "@/assets/house-of-motorcycle-logo.png";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: brandPageMeta(
      "تعيين كلمة مرور جديدة",
      "تعيين كلمة مرور جديدة لحساب موظف بيت الموتسيكلات.",
      [{ name: "robots", content: "noindex" }],
    ),
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [reveal, setReveal] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password"));
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("تم تحديث كلمة المرور");
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(235,100,8,0.18),transparent_60%)]"
      />
      <div aria-hidden className="auth-grid pointer-events-none absolute inset-0 opacity-40" />
      <div className="animate-fade-up relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="relative">
            <div className="absolute inset-0 rounded-3xl bg-brand/35 blur-2xl" />
            <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] shadow-[0_18px_44px_-20px_rgba(235,100,8,0.7)] backdrop-blur-xl">
              <img src={logo} alt={BRAND.nameAr} className="h-12 w-12 object-contain" />
            </div>
          </div>
          <h1 className="mt-4 font-display text-xl font-bold">كلمة مرور جديدة</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            اختر كلمة مرور قوية لحسابك في {BRAND.nameAr}.
          </p>
        </div>

        <form onSubmit={onSubmit} className="glass-card space-y-4 p-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand/25 bg-brand/10 text-brand-light">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-xs font-medium text-foreground/80">
              كلمة المرور
            </Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={reveal ? "text" : "password"}
                minLength={8}
                required
                dir="ltr"
                autoComplete="new-password"
                placeholder="8 أحرف على الأقل"
                className="h-11 rounded-xl border-white/10 bg-black/25 pr-3 pl-10"
              />
              <button
                type="button"
                onClick={() => setReveal((v) => !v)}
                onMouseDown={(e) => e.preventDefault()}
                aria-label={reveal ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              8 أحرف على الأقل، ويُفضّل مزيج من الحروف والأرقام والرموز.
            </p>
          </div>
          <Button
            className="web3-cta h-11 w-full rounded-xl text-sm font-semibold text-primary-foreground shadow-[0_18px_44px_-18px_rgba(235,100,8,0.85)]"
            disabled={loading}
          >
            {loading ? <Loader2 className="animate-spin" /> : <KeyRound />} حفظ كلمة المرور
          </Button>
          <Button asChild variant="ghost" className="w-full rounded-xl">
            <Link to="/auth">
              <ArrowRight /> رجوع لتسجيل الدخول
            </Link>
          </Button>
          <div className="flex items-center justify-center gap-1.5 border-t border-white/[0.06] pt-3 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-light" />
            اتصال مشفّر · الصلاحيات محكومة بـ RLS
          </div>
        </form>
      </div>
    </div>
  );
}
