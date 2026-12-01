import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import logo from "@/assets/house-of-motorcycle-logo.png";
import hero from "@/assets/hero-section.png";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: brandPageMeta("تسجيل الدخول", "تسجيل دخول موظفي بيت الموتسيكلات إلى نظام الإدارة.", [
      { name: "robots", content: "noindex" },
    ]),
  }),
  component: AuthPage,
});

const CTA_CLASS =
  "web3-cta h-11 w-full rounded-xl text-sm font-semibold text-primary-foreground shadow-[0_18px_44px_-18px_rgba(235,100,8,0.85)] transition-all hover:text-primary-foreground hover:shadow-[0_22px_54px_-16px_rgba(235,100,8,0.95)] active:scale-[0.99]";

function AuthPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"signin" | "forgot">("signin");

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

  async function onForgot(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(String(fd.get("email")), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك.");
    setMode("signin");
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <img
        src={hero}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-background/45" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/85 via-background/55 to-background" />
      <div className="auth-grid absolute inset-0 opacity-60" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(235,100,8,0.22),transparent_55%)]" />
      <div className="auth-orb -left-24 top-1/4 h-80 w-80 bg-brand/25" />
      <div className="auth-orb -right-16 bottom-0 h-72 w-72 bg-brand-light/20 [animation-delay:-6s]" />

      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
        <div className="animate-fade-up w-full max-w-md">
          <header className="mb-6 flex flex-col items-center text-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-3xl bg-brand/40 blur-2xl" />
              <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-white/10 bg-white/[0.05] shadow-[0_20px_60px_-20px_rgba(235,100,8,0.65)] backdrop-blur-xl">
                <img src={logo} alt={BRAND.nameAr} className="h-20 w-20 object-contain" />
              </div>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-[11px] font-medium text-brand-light">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-brand opacity-75 motion-safe:animate-ping" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand" />
              </span>
              <Sparkles className="h-3 w-3" />
              نظام إدارة المعرض · ERP + CRM
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight [text-shadow:0_2px_24px_rgba(0,0,0,0.65)]">
              مرحبًا بك في {BRAND.nameAr}
            </h1>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground [text-shadow:0_1px_16px_rgba(0,0,0,0.8)]">
              سجّل دخولك لمتابعة العملاء والوحدات والمبيعات في مكان واحد.
            </p>
          </header>

          <div className="glass-card p-6 sm:p-8">
            {mode === "forgot" ? (
              <form onSubmit={onForgot} className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand/25 bg-brand/10 text-brand-light">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">استعادة كلمة المرور</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    اكتب بريدك الإلكتروني وهنبعتلك رابط لإعادة تعيين كلمة المرور.
                  </p>
                </div>
                <Field
                  name="email"
                  label="البريد الإلكتروني"
                  type="email"
                  icon={Mail}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={loading}
                />
                <Button type="submit" className={CTA_CLASS} disabled={loading}>
                  {loading ? <Loader2 className="animate-spin" /> : <Mail />} إرسال رابط الاستعادة
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => setMode("signin")}
                >
                  <ArrowRight /> رجوع لتسجيل الدخول
                </Button>
              </form>
            ) : (
              <form onSubmit={onSignIn} className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold">تسجيل الدخول</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    استخدم بيانات الحساب التي اعتمدتها إدارة النظام.
                  </p>
                </div>
                <Field
                  name="email"
                  label="البريد الإلكتروني"
                  type="email"
                  icon={Mail}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={loading}
                />
                <Field
                  name="password"
                  label="كلمة المرور"
                  type="password"
                  icon={Lock}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  disabled={loading}
                />
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setMode("forgot")}
                    className="rounded text-xs font-medium text-brand-light transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    نسيت كلمة المرور؟
                  </button>
                  <span className="text-[11px] text-muted-foreground">للموظفين المعتمدين فقط</span>
                </div>
                <Button type="submit" className={CTA_CLASS} disabled={loading}>
                  {loading ? <Loader2 className="animate-spin" /> : <LogIn />} دخول آمن
                </Button>
                <p className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  حساب الموظف يُنشأ ويُعتمد من إدارة النظام — لا يوجد تسجيل ذاتي من هذه الصفحة.
                </p>
              </form>
            )}

            <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-white/[0.06] pt-4 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-light" />
              اتصال مشفّر · الصلاحيات محكومة بـ RLS
            </div>
          </div>

          <p
            className="mt-5 text-center text-[11px] tracking-[0.18em] text-muted-foreground/60"
            dir="ltr"
          >
            HOUSE OF <span className="text-brand-light">MOTORCYCLE</span>
          </p>
        </div>
      </div>
    </div>
  );
}

type FieldProps = {
  name: string;
  label: string;
  type?: string;
  minLength?: number;
  placeholder?: string;
  autoComplete?: string;
  icon?: LucideIcon;
  hint?: string;
  disabled?: boolean;
};

function Field({
  name,
  label,
  type = "text",
  minLength,
  placeholder,
  autoComplete,
  icon: Icon,
  hint,
  disabled,
}: FieldProps) {
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";
  const isLtr = type === "email" || type === "password";

  return (
    <div className="space-y-1.5">
      <Label htmlFor={name} className="text-xs font-medium text-foreground/80">
        {label}
      </Label>
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        )}
        <Input
          id={name}
          name={name}
          type={isPassword && reveal ? "text" : type}
          required
          minLength={minLength}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          dir={isLtr ? "ltr" : undefined}
          className={cn(
            "h-11 rounded-xl border-white/10 bg-black/25 text-sm shadow-none placeholder:text-muted-foreground/60 focus-visible:border-brand/50 focus-visible:ring-2 focus-visible:ring-brand/30",
            Icon && "pr-10",
            isPassword && "pl-10",
          )}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            onMouseDown={(e) => e.preventDefault()}
            aria-label={reveal ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
