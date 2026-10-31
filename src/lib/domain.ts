// Business vocabulary and pure rules shared across the app.
// Server-side rules (RLS, commands) are the source of truth; these mirror them for the UI.

export type AppRole =
  | "owner"
  | "general_manager"
  | "sales_manager"
  | "moderator"
  | "sales"
  | "inventory_manager"
  | "accountant"
  | "collections"
  | "viewer";

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: "المالك",
  general_manager: "المدير العام",
  sales_manager: "مدير المبيعات",
  moderator: "مودريتور",
  sales: "موظف مبيعات",
  inventory_manager: "مسؤول المخزون",
  accountant: "محاسب",
  collections: "مسؤول التحصيل",
  viewer: "مشاهد تقارير",
};

export const ALL_ROLES = Object.keys(ROLE_LABELS) as AppRole[];

const MANAGER_ROLES: AppRole[] = ["owner", "general_manager", "sales_manager"];
const CRM_ROLES: AppRole[] = ["owner", "general_manager", "sales_manager", "moderator", "sales"];
const INVENTORY_ROLES: AppRole[] = ["owner", "general_manager", "inventory_manager"];
const COST_ROLES: AppRole[] = ["owner", "general_manager", "inventory_manager", "accountant"];

const hasAny = (roles: AppRole[], allowed: AppRole[]) => roles.some((r) => allowed.includes(r));
export const isOwner = (roles: AppRole[]) => roles.includes("owner");
export const isManager = (roles: AppRole[]) => hasAny(roles, MANAGER_ROLES);
export const isCrmUser = (roles: AppRole[]) => hasAny(roles, CRM_ROLES);
export const canManageInventory = (roles: AppRole[]) => hasAny(roles, INVENTORY_ROLES);
/** Moderators and sales staff never see purchase cost or profit (SEC-01). */
export const canSeeCost = (roles: AppRole[]) => hasAny(roles, COST_ROLES);
export const canSeeAudit = (roles: AppRole[]) => hasAny(roles, ["owner", "general_manager"]);

export type BadgeTone = "default" | "secondary" | "success" | "warning" | "info" | "lime" | "muted" | "destructive";

export const LEAD_STAGES = [
  { value: "new", label: "جديد", tone: "info" },
  { value: "contacted", label: "تم التواصل", tone: "secondary" },
  { value: "qualified", label: "مؤهل", tone: "secondary" },
  { value: "interested", label: "مهتم", tone: "lime" },
  { value: "negotiation", label: "تفاوض", tone: "warning" },
  { value: "reserved", label: "حجز", tone: "warning" },
  { value: "won", label: "تم البيع", tone: "success" },
  { value: "lost", label: "مغلق / خسارة", tone: "destructive" },
] as const satisfies readonly { value: string; label: string; tone: BadgeTone }[];

export type LeadStage = (typeof LEAD_STAGES)[number]["value"];
export const stageMeta = (s: string) => LEAD_STAGES.find((x) => x.value === s) ?? LEAD_STAGES[0];
export const OPEN_STAGES: LeadStage[] = ["new", "contacted", "qualified", "interested", "negotiation", "reserved"];

export const LEAD_SOURCES: Record<string, string> = {
  whatsapp: "واتساب",
  messenger: "ماسنجر",
  facebook: "فيسبوك",
  instagram: "إنستجرام",
  tiktok: "تيك توك",
  phone: "مكالمة هاتفية",
  walk_in: "زيارة المعرض",
  referral: "ترشيح",
  other: "أخرى",
};

export const CUSTOMER_TYPES: Record<string, string> = {
  potential: "عميل محتمل",
  regular: "عميل عادي",
};

export const PAYMENT_PREFS: Record<string, string> = {
  cash: "كاش",
  installments: "تقسيط",
  undecided: "لم يحدد",
};

export const PRIORITIES: Record<string, string> = { low: "منخفضة", normal: "عادية", high: "عالية" };

export const ACTIVITY_TYPES: Record<string, string> = {
  call: "مكالمة",
  whatsapp: "رسالة واتساب",
  messenger: "رسالة ماسنجر",
  visit: "زيارة",
  note: "ملاحظة",
  stage_change: "تغيير مرحلة",
  assignment: "تحويل",
  follow_up: "متابعة",
  created: "تسجيل",
};

export const CATEGORIES: Record<string, string> = {
  motorcycle: "موتوسيكل",
  scooter: "سكوتر",
  tricycle: "تروسيكل",
};

export const UNIT_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  in_inspection: { label: "تحت الفحص", tone: "warning" },
  available: { label: "متاح", tone: "success" },
  reserved: { label: "محجوز", tone: "info" },
  sold: { label: "مباع", tone: "secondary" },
  delivered: { label: "تم التسليم", tone: "muted" },
  returned: { label: "مرتجع", tone: "destructive" },
};

export const UNIT_CONDITIONS: Record<string, string> = { new: "جديد", used: "مستعمل", damaged: "به عيب" };

export const MOVEMENT_TYPES: Record<string, string> = {
  receipt: "استلام",
  transfer: "نقل",
  inspection_pass: "اجتياز فحص",
  reservation: "حجز",
  sale: "بيع",
  delivery: "تسليم",
  return: "مرتجع",
  adjustment: "تسوية",
};

export const LOCATION_TYPES: Record<string, string> = {
  showroom: "صالة عرض",
  warehouse: "مخزن",
  inspection: "فحص",
};

/**
 * Egyptian phone normalization — mirrors public.normalize_phone in the database.
 * Converts Arabic-Indic digits, strips symbols, and maps +20 / 0020 / 10-digit forms to 01XXXXXXXXX.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  let d = input.replace(/[٠-٩۰-۹]/g, (ch) => {
    const i = arabic.indexOf(ch);
    return String(i >= 0 ? i : persian.indexOf(ch));
  });
  d = d.replace(/[^0-9]/g, "");
  if (d.startsWith("0020")) d = "0" + d.slice(4);
  else if (d.startsWith("20") && d.length === 12) d = "0" + d.slice(2);
  else if (d.length === 10 && d.startsWith("1")) d = "0" + d;
  return d || null;
}

export type FollowUpState = "overdue" | "today" | "upcoming";

/** Same logic as the old MASTER sheet column M: overdue / today / upcoming for pending follow-ups. */
export function followUpState(dueAt: string | Date, status: string, now: Date = new Date()): FollowUpState | null {
  if (status !== "pending") return null;
  const due = new Date(dueAt);
  if (due.getTime() < now.getTime()) return "overdue";
  const sameDay =
    due.getFullYear() === now.getFullYear() && due.getMonth() === now.getMonth() && due.getDate() === now.getDate();
  return sameDay ? "today" : "upcoming";
}

export const FOLLOW_UP_LABELS: Record<FollowUpState, { label: string; tone: BadgeTone }> = {
  overdue: { label: "متأخر", tone: "destructive" },
  today: { label: "اليوم", tone: "warning" },
  upcoming: { label: "قادمة", tone: "success" },
};

const egp = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
export const formatMoney = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : `${egp.format(Number(v))} ج.م`;
export const formatNumber = (v: number | null | undefined) => egp.format(Number(v ?? 0));

const dt = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });
const d = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium" });
export const formatDateTime = (v: string | null | undefined) => (v ? dt.format(new Date(v)) : "—");
export const formatDate = (v: string | null | undefined) => (v ? d.format(new Date(v)) : "—");

export const conversionRate = (won: number, total: number) => (total > 0 ? won / total : 0);
export const formatPercent = (r: number) => `${Math.round(r * 100)}%`;
