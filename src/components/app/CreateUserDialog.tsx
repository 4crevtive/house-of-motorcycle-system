import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  UserPlus,
  UserRound,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField, NativeSelect } from "@/components/app/ui";
import { ALL_ROLES, ROLE_LABELS, normalizePhone, type AppRole } from "@/lib/domain";
import { errorMessage, usePermissions } from "@/lib/session";
import { cn } from "@/lib/utils";

type Branch = { id: string; name: string; code: string; is_active: boolean };

const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

function generatePassword(length = 12) {
  const random = new Uint32Array(length);
  crypto.getRandomValues(random);
  return Array.from(random, (value) => PASSWORD_ALPHABET[value % PASSWORD_ALPHABET.length]).join(
    "",
  );
}

function useActiveBranches(enabled: boolean) {
  return useQuery({
    queryKey: ["branches", "active"],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("id, name, code, is_active")
        .eq("is_active", true)
        .order("code");
      if (error) throw error;
      return (data ?? []) as Branch[];
    },
  });
}

type CreateUserResponse = {
  user: { id: string; email: string; full_name: string; roles: string[]; branch_id: string | null };
};

async function createEmployee(payload: {
  full_name: string;
  email: string;
  password: string;
  phone: string | null;
  employee_code: string | null;
  branch_id: string | null;
  roles: AppRole[];
}) {
  const { data, error } = await supabase.functions.invoke<CreateUserResponse & { error?: string }>(
    "admin-create-user",
    { body: payload },
  );

  if (error) {
    let message = error.message || "تعذر إنشاء الحساب.";
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === "function") {
      try {
        const parsed = (await context.json()) as { error?: string };
        if (parsed?.error) message = parsed.error;
      } catch {
        /* keep the generic message */
      }
    }
    throw new Error(message);
  }

  if (data?.error) throw new Error(data.error);
  return data;
}

export function CreateUserDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const perms = usePermissions();
  const qc = useQueryClient();
  const branches = useActiveBranches(open);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [branchId, setBranchId] = useState("");
  const [roles, setRoles] = useState<AppRole[]>(["sales"]);
  const [reveal, setReveal] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const availableRoles = useMemo(
    () => (perms.isOwner ? ALL_ROLES : ALL_ROLES.filter((role) => role !== "owner")),
    [perms.isOwner],
  );

  useEffect(() => {
    if (!open) {
      setFullName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setEmployeeCode("");
      setBranchId("");
      setRoles(["sales"]);
      setReveal(false);
      setInlineError(null);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: createEmployee,
    onSuccess: (data) => {
      toast.success(`تم إنشاء حساب ${data?.user.email ?? email}`, {
        description: "الحساب يعمل الآن — سلّم الموظف البريد وكلمة المرور.",
      });
      qc.invalidateQueries({ queryKey: ["staff"] });
      onOpenChange(false);
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : errorMessage(error);
      setInlineError(message);
      toast.error(message);
    },
  });

  const normalizedPhone = phone.trim() ? normalizePhone(phone) : null;
  const phoneInvalid = phone.trim().length > 0 && !normalizedPhone;

  const canSubmit =
    fullName.trim().length >= 3 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) &&
    password.length >= 8 &&
    roles.length > 0 &&
    !phoneInvalid &&
    !create.isPending;

  function toggleRole(role: AppRole) {
    setRoles((current) =>
      current.includes(role) ? current.filter((r) => r !== role) : [...current, role],
    );
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setInlineError(null);
    create.mutate({
      full_name: fullName.trim(),
      email: email.trim().toLowerCase(),
      password,
      phone: normalizedPhone,
      employee_code: employeeCode.trim() || null,
      branch_id: branchId || null,
      roles,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (create.isPending ? undefined : onOpenChange(next))}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand/30 bg-brand/15 text-brand-light">
              <UserPlus className="h-4 w-4" />
            </span>
            إضافة مستخدم جديد
          </DialogTitle>
          <DialogDescription>
            ينشئ الحساب فورًا بصلاحية الدخول، ويُسند له الدور والفرع المحددين. سلّم الموظف البريد وكلمة
            المرور بعد الحفظ.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="اسم الموظف" className="sm:col-span-2">
              <div className="relative">
                <UserRound className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="مثال: أحمد محمود"
                  autoComplete="name"
                  required
                  className="pr-9"
                />
              </div>
            </FormField>

            <FormField label="البريد الإلكتروني">
              <Input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                type="email"
                dir="ltr"
                autoComplete="off"
                required
              />
            </FormField>

            <FormField label="رقم الموبايل (اختياري)">
              <Input
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="01xxxxxxxxx"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="off"
              />
              {phoneInvalid && (
                <p className="text-[11px] text-destructive">رقم غير صالح — راجع الرقم.</p>
              )}
            </FormField>

            <FormField label="كلمة المرور" className="sm:col-span-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="8 أحرف على الأقل"
                    type={reveal ? "text" : "password"}
                    dir="ltr"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    className="pl-10 pr-3"
                  />
                  <button
                    type="button"
                    onClick={() => setReveal((value) => !value)}
                    onMouseDown={(event) => event.preventDefault()}
                    aria-label={reveal ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 shrink-0"
                  onClick={() => {
                    setPassword(generatePassword());
                    setReveal(true);
                  }}
                  title="توليد كلمة مرور قوية"
                >
                  <RefreshCw /> توليد
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 shrink-0"
                  disabled={password.length === 0}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(password);
                      toast.success("تم نسخ كلمة المرور");
                    } catch {
                      toast.error("تعذر النسخ — انسخها يدويًا.");
                    }
                  }}
                  title="نسخ كلمة المرور"
                >
                  <Copy /> نسخ
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                8 أحرف على الأقل. يُنصح باستخدام «توليد» ثم نسخها وتسليمها للموظف.
              </p>
            </FormField>

            <FormField label="كود الموظف (اختياري)">
              <Input
                value={employeeCode}
                onChange={(event) => setEmployeeCode(event.target.value)}
                placeholder="EMP-001"
                dir="ltr"
                autoComplete="off"
              />
            </FormField>

            <FormField label="الفرع">
              <NativeSelect
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
                disabled={branches.isLoading}
              >
                <option value="">
                  {branches.isLoading ? "جارٍ تحميل الفروع…" : "بدون فرع محدد"}
                </option>
                {(branches.data ?? []).map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.code})
                  </option>
                ))}
              </NativeSelect>
              {branches.isError && (
                <p className="text-[11px] text-destructive">تعذر تحميل الفروع.</p>
              )}
            </FormField>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground/85">الأدوار والصلاحيات</span>
              <span className="text-[11px] text-muted-foreground">
                {roles.length > 0 ? `${roles.length} دور محدد` : "اختر دورًا واحدًا على الأقل"}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
              {availableRoles.map((role) => {
                const on = roles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleRole(role)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
                      on
                        ? "border-brand/40 bg-brand/15 text-brand-light"
                        : "border-white/10 bg-white/[0.03] text-muted-foreground hover:border-white/20 hover:text-foreground",
                    )}
                  >
                    {on && <Check className="h-3 w-3" />}
                    {ROLE_LABELS[role]}
                  </button>
                );
              })}
            </div>
            {!perms.isOwner && (
              <p className="text-[11px] text-muted-foreground">
                دور «المالك» يُمنح بواسطة المالك فقط.
              </p>
            )}
          </div>

          {inlineError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {inlineError}
            </div>
          )}

          <DialogFooter className="gap-2 border-t border-white/[0.06] pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={create.isPending}
            >
              إلغاء
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {create.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
              إنشاء الحساب
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
