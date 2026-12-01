// Server function that creates an employee account (auth user + profile + roles).
//
// Why a server function and not an edge function:
//  - This is a TanStack Start app, so its server code ships with the app itself.
//  - The service-role key stays on the server (`client.server.ts`) and never reaches
//    the browser, so the client cannot create users or grant roles on its own.
//
// Security:
//  - `requireSupabaseAuth` rejects requests without a valid signed-in Supabase JWT.
//  - Only `owner` / `general_manager` may create accounts.
//  - Only `owner` may grant the `owner` role.
//  - On any failure after the auth user is created, the account is rolled back.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ALL_ROLES, type AppRole } from "@/lib/domain";

const ROLE_VALUES = ALL_ROLES as [AppRole, ...AppRole[]];

const createEmployeeInput = z.object({
  full_name: z.string().trim().min(3, "اسم الموظف مطلوب (3 أحرف على الأقل)."),
  email: z.string().trim().toLowerCase().email("البريد الإلكتروني غير صالح."),
  password: z.string().min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل."),
  phone: z.string().trim().nullable(),
  employee_code: z.string().trim().nullable(),
  branch_id: z.string().uuid("الفرع غير صالح.").nullable(),
  roles: z.array(z.enum(ROLE_VALUES)).min(1, "اختر دورًا واحدًا على الأقل للموظف."),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeInput>;

export type CreatedEmployee = {
  id: string;
  email: string;
  full_name: string;
  roles: AppRole[];
  branch_id: string | null;
};

export type CreateEmployeeResult =
  { ok: true; user: CreatedEmployee } | { ok: false; error: string };

export const createEmployeeAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(createEmployeeInput)
  .handler(async ({ data, context }): Promise<CreateEmployeeResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // --- Who is calling, and may they create accounts? -----------------------
    const { data: callerRoleRows, error: callerRolesError } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);

    if (callerRolesError) {
      console.error("[createEmployeeAccount] failed to read caller roles", callerRolesError);
      return { ok: false, error: "تعذر التحقق من صلاحياتك." };
    }

    const callerRoles = new Set((callerRoleRows ?? []).map((row) => row.role));
    const callerIsOwner = callerRoles.has("owner");

    if (!callerIsOwner && !callerRoles.has("general_manager")) {
      return { ok: false, error: "إنشاء الحسابات متاح للمالك أو المدير العام فقط." };
    }
    if (data.roles.includes("owner") && !callerIsOwner) {
      return { ok: false, error: "منح دور «المالك» متاح للمالك فقط." };
    }

    // --- Branch must exist and be active ------------------------------------
    if (data.branch_id) {
      const { data: branch, error: branchError } = await supabaseAdmin
        .from("branches")
        .select("id, is_active")
        .eq("id", data.branch_id)
        .maybeSingle();

      if (branchError) {
        console.error("[createEmployeeAccount] failed to read branch", branchError);
        return { ok: false, error: "تعذر التحقق من الفرع." };
      }
      if (!branch) {
        return { ok: false, error: "الفرع المحدد غير موجود." };
      }
      if (!branch.is_active) {
        return { ok: false, error: "الفرع المحدد غير نشط." };
      }
    }

    // --- Create the auth user (email confirmed, so they can sign in at once) -
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.full_name,
        ...(data.phone ? { phone: data.phone } : {}),
        ...(data.branch_id ? { branch_id: data.branch_id } : {}),
      },
    });

    if (createError || !created?.user) {
      const message = createError?.message ?? "";
      console.error("[createEmployeeAccount] createUser failed", message);
      if (/already|exists|registered/i.test(message)) {
        return { ok: false, error: "هذا البريد الإلكتروني مسجّل بالفعل." };
      }
      if (/password/i.test(message)) {
        return { ok: false, error: "كلمة المرور غير مقبولة، جرّب كلمة أقوى." };
      }
      return { ok: false, error: "تعذر إنشاء الحساب. حاول مرة أخرى." };
    }

    const userId = created.user.id;

    const rollback = async () => {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
      await supabaseAdmin.from("profiles").delete().eq("id", userId);
      await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => undefined);
    };

    // --- Profile (the signup trigger may have already inserted a row) --------
    const { error: profileError } = await supabaseAdmin.from("profiles").upsert(
      {
        id: userId,
        full_name: data.full_name,
        email: data.email,
        phone: data.phone,
        employee_code: data.employee_code,
        branch_id: data.branch_id,
        is_active: true,
      },
      { onConflict: "id" },
    );

    if (profileError) {
      console.error("[createEmployeeAccount] profile upsert failed", profileError);
      await rollback();
      if (/employee_code|duplicate|unique/i.test(profileError.message)) {
        return { ok: false, error: "كود الموظف مستخدم بالفعل." };
      }
      return { ok: false, error: "تم إلغاء الإنشاء: تعذر حفظ بيانات الموظف." };
    }

    // --- Roles: clear anything the trigger set, then insert the chosen ones --
    await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);

    const { error: rolesError } = await supabaseAdmin.from("user_roles").insert(
      data.roles.map((role) => ({
        user_id: userId,
        role,
        assigned_by: context.userId,
        branch_id: data.branch_id,
      })),
    );

    if (rolesError) {
      console.error("[createEmployeeAccount] roles insert failed", rolesError);
      await rollback();
      return { ok: false, error: "تم إلغاء الإنشاء: تعذر إسناد الأدوار." };
    }

    return {
      ok: true,
      user: {
        id: userId,
        email: data.email,
        full_name: data.full_name,
        roles: data.roles,
        branch_id: data.branch_id,
      },
    };
  });
