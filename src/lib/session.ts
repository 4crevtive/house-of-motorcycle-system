import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "./domain";
import * as rules from "./domain";

export type Me = {
  id: string;
  email: string | null;
  fullName: string;
  isActive: boolean;
  roles: AppRole[];
  branch: { id: string; name: string; code: string } | null;
};

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    staleTime: 60_000,
    queryFn: async (): Promise<Me | null> => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) return null;
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("full_name, email, is_active, branch_id, branches(id, name, code)").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);
      return {
        id: user.id,
        email: user.email ?? null,
        fullName: profile?.full_name || user.email || "",
        isActive: profile?.is_active ?? true,
        roles: (roles ?? []).map((r) => r.role as AppRole),
        branch: profile?.branches
          ? { id: profile.branches.id, name: profile.branches.name, code: profile.branches.code }
          : null,
      };
    },
  });
}

export function usePermissions() {
  const { data: me } = useMe();
  const roles = me?.isActive ? (me?.roles ?? []) : [];
  return {
    me,
    roles,
    isStaff: roles.length > 0,
    isOwner: rules.isOwner(roles),
    isManager: rules.isManager(roles),
    isCrmUser: rules.isCrmUser(roles),
    canManageInventory: rules.canManageInventory(roles),
    canSeeCost: rules.canSeeCost(roles),
    canSeeAudit: rules.canSeeAudit(roles),
    canCollect: rules.canCollect(roles),
    canVerifyPayments: rules.canVerifyPayments(roles),
    isTopManager: rules.isTopManager(roles),
    canFinance: rules.canFinance(roles),
  };
}

/** Staff directory (id → name) for owner columns and pickers. */
export function useStaff() {
  return useQuery({
    queryKey: ["staff"],
    staleTime: 60_000,
    queryFn: async () => {
      const [{ data: profiles }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, is_active, employee_code, phone").order("full_name"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      return (profiles ?? []).map((p) => ({
        ...p,
        roles: (roles ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as AppRole),
      }));
    },
  });
}

export function useStaffName() {
  const { data } = useStaff();
  return (id: string | null | undefined) => {
    if (!id) return "—";
    const p = data?.find((s) => s.id === id);
    return p?.full_name || p?.email || "—";
  };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) {
    const m = String((e as { message: unknown }).message);
    if (m.includes("vehicle_units_chassis_unique")) return "رقم الشاسيه مسجل بالفعل";
    if (m.includes("duplicate key")) return "القيمة مسجلة من قبل";
    if (m.includes("one_active_reservation_per_unit")) return "الوحدة محجوزة بالفعل";
    if (m.includes("invoice_uses_reservation_once")) return "هذا الحجز تحول لفاتورة من قبل";
    if (m.includes("row-level security")) return "ليس لديك صلاحية لتنفيذ هذا الإجراء";
    return m;
  }
  return "حدث خطأ غير متوقع";
}
