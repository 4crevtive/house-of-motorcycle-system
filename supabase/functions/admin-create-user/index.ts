// Creates an employee account from inside the app.
//
// Called by the "إضافة مستخدم" dialog on /admin/users through
// `supabase.functions.invoke("admin-create-user", { body })`.
//
// Security:
//  - Requires a valid signed-in user (JWT verified below).
//  - Only `owner` / `general_manager` may create accounts.
//  - Only `owner` may grant the `owner` role.
//  - Uses the service-role key server-side only; it is never sent to the browser.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const ALLOWED_ROLES = [
  "owner",
  "general_manager",
  "sales_manager",
  "moderator",
  "sales",
  "inventory_manager",
  "accountant",
  "collections",
  "viewer",
] as const;

type AppRole = (typeof ALLOWED_ROLES)[number];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function fail(message: string, status = 400) {
  return json({ error: message }, status);
}

function normalizeEmail(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function optionalText(value: unknown) {
  const text = String(value ?? "").trim();
  return text.length > 0 ? text : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return fail("الطريقة غير مدعومة.", 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[admin-create-user] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    return fail("إعدادات الخادم غير مكتملة.", 500);
  }

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return fail("يجب تسجيل الدخول أولًا.", 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerData, error: callerError } = await admin.auth.getUser(token);
  const caller = callerData?.user;
  if (callerError || !caller) {
    return fail("جلسة غير صالحة، سجّل الدخول من جديد.", 401);
  }

  const { data: callerRoleRows, error: callerRolesError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", caller.id);
  if (callerRolesError) {
    console.error("[admin-create-user] Failed to read caller roles", callerRolesError);
    return fail("تعذر التحقق من صلاحياتك.", 500);
  }

  const callerRoles = new Set((callerRoleRows ?? []).map((row) => row.role as AppRole));
  const callerIsOwner = callerRoles.has("owner");
  if (!callerIsOwner && !callerRoles.has("general_manager")) {
    return fail("إنشاء الحسابات متاح للمالك أو المدير العام فقط.", 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("بيانات غير صالحة.");
  }

  const email = normalizeEmail(body.email);
  const password = String(body.password ?? "");
  const fullName = String(body.full_name ?? "").trim();
  const phone = optionalText(body.phone);
  const employeeCode = optionalText(body.employee_code);
  const branchId = optionalText(body.branch_id);

  const requestedRoles = Array.isArray(body.roles) ? body.roles : [];
  const roles = [...new Set(requestedRoles.map((role) => String(role)))] as string[];

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return fail("البريد الإلكتروني غير صالح.");
  }
  if (password.length < 8) {
    return fail("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
  }
  if (fullName.length < 3) {
    return fail("اسم الموظف مطلوب (3 أحرف على الأقل).");
  }
  if (roles.length === 0) {
    return fail("اختر دورًا واحدًا على الأقل للموظف.");
  }
  const invalidRole = roles.find((role) => !ALLOWED_ROLES.includes(role as AppRole));
  if (invalidRole) {
    return fail(`دور غير معروف: ${invalidRole}`);
  }
  if (roles.includes("owner") && !callerIsOwner) {
    return fail("منح دور «المالك» متاح للمالك فقط.", 403);
  }

  if (branchId) {
    const { data: branch, error: branchError } = await admin
      .from("branches")
      .select("id, is_active")
      .eq("id", branchId)
      .maybeSingle();
    if (branchError) {
      console.error("[admin-create-user] Failed to read branch", branchError);
      return fail("تعذر التحقق من الفرع.", 500);
    }
    if (!branch) {
      return fail("الفرع المحدد غير موجود.");
    }
    if (!branch.is_active) {
      return fail("الفرع المحدد غير نشط.");
    }
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      phone,
      ...(branchId ? { branch_id: branchId } : {}),
    },
  });

  if (createError || !created?.user) {
    const message = createError?.message ?? "تعذر إنشاء الحساب.";
    console.error("[admin-create-user] createUser failed", message);
    if (/already|exists|registered/i.test(message)) {
      return fail("هذا البريد الإلكتروني مسجّل بالفعل.", 409);
    }
    if (/password/i.test(message)) {
      return fail("كلمة المرور غير مقبولة، جرّب كلمة أقوى.", 400);
    }
    return fail("تعذر إنشاء الحساب. حاول مرة أخرى.", 400);
  }

  const userId = created.user.id;

  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: userId,
      full_name: fullName,
      email,
      phone,
      employee_code: employeeCode,
      branch_id: branchId,
      is_active: true,
    },
    { onConflict: "id" },
  );

  if (profileError) {
    console.error("[admin-create-user] profile upsert failed", profileError);
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    if (/employee_code|duplicate|unique/i.test(profileError.message)) {
      return fail("كود الموظف مستخدم بالفعل.", 409);
    }
    return fail("تم إلغاء الإنشاء: تعذر حفظ بيانات الموظف.", 500);
  }

  const { error: rolesError } = await admin.from("user_roles").insert(
    roles.map((role) => ({
      user_id: userId,
      role,
      assigned_by: caller.id,
      branch_id: branchId,
    })),
  );

  if (rolesError) {
    console.error("[admin-create-user] roles insert failed", rolesError);
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    return fail("تم إلغاء الإنشاء: تعذر إسناد الأدوار.", 500);
  }

  return json({
    user: {
      id: userId,
      email,
      full_name: fullName,
      roles,
      branch_id: branchId,
    },
  });
});
