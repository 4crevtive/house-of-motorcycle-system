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

// ---------- Reservations, payments, sales (Phase 4) ----------
// Mirrors public.can_collect / can_verify_payments / discount_limit_pct and the create_invoice approval rule.

const COLLECT_ROLES: AppRole[] = [...CRM_ROLES, "accountant", "collections"];
const VERIFY_ROLES: AppRole[] = ["owner", "general_manager", "accountant"];
const TOP_ROLES: AppRole[] = ["owner", "general_manager"];
export const canCollect = (roles: AppRole[]) => hasAny(roles, COLLECT_ROLES);
export const canVerifyPayments = (roles: AppRole[]) => hasAny(roles, VERIFY_ROLES);
export const isTopManager = (roles: AppRole[]) => hasAny(roles, TOP_ROLES);

export const SETTING_KEYS = [
  "deposit_min_amount",
  "reservation_days",
  "discount_limit_sales_manager_pct",
  "discount_limit_sales_pct",
  "discount_limit_moderator_pct",
  "warranty_months",
  "installment_max_months",
  "installment_interest_max_pct",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export type AppSettings = Record<SettingKey, number>;
export function settingsFromRows(rows: { key: string; value: number | string }[] | null | undefined): AppSettings {
  const out = Object.fromEntries(SETTING_KEYS.map((k) => [k, 0])) as AppSettings;
  for (const r of rows ?? []) if ((SETTING_KEYS as readonly string[]).includes(r.key)) out[r.key as SettingKey] = Number(r.value);
  return out;
}

/** Highest discount % the user may give without approval. Owner / general manager are unlimited (100). */
export function discountLimitPct(roles: AppRole[], s: AppSettings): number {
  if (isTopManager(roles)) return 100;
  return Math.max(
    0,
    roles.includes("sales_manager") ? s.discount_limit_sales_manager_pct : 0,
    roles.includes("sales") ? s.discount_limit_sales_pct : 0,
    roles.includes("moderator") ? s.discount_limit_moderator_pct : 0,
  );
}

export type InvoiceLineInput = { listPrice: number | null; minimumPrice: number | null; unitPrice: number };

export function invoiceTotals(lines: InvoiceLineInput[]) {
  const subtotal = lines.reduce((s, l) => s + (l.listPrice ?? l.unitPrice), 0);
  const total = lines.reduce((s, l) => s + l.unitPrice, 0);
  const discount = Math.max(subtotal - total, 0);
  return { subtotal, total, discount, discountPct: subtotal > 0 ? (discount * 100) / subtotal : 0 };
}

/** An invoice needs manager approval when the discount exceeds the user's limit or any price is under the model minimum. */
export function invoiceApproval(roles: AppRole[], s: AppSettings, lines: InvoiceLineInput[]): { needsApproval: boolean; reason: string | null } {
  if (isTopManager(roles)) return { needsApproval: false, reason: null };
  const belowMin = lines.some((l) => l.minimumPrice !== null && l.unitPrice < l.minimumPrice);
  if (belowMin) return { needsApproval: true, reason: "سعر أقل من الحد الأدنى للبيع" };
  const limit = discountLimitPct(roles, s);
  const { discountPct } = invoiceTotals(lines);
  if (discountPct > limit) return { needsApproval: true, reason: `خصم أعلى من حدك (${limit}%)` };
  return { needsApproval: false, reason: null };
}

/** Remaining amount: total − applied deposit − every non-void receipt on the invoice. */
export function invoiceBalance(total: number, depositApplied: number, payments: { amount: number | string; status: string }[]) {
  const paid = payments.filter((p) => p.status !== "void").reduce((s, p) => s + Number(p.amount), 0);
  return Number(total) - Number(depositApplied) - paid;
}

// ---------- Installment finance (interest) ----------
// Mirrors public.set_invoice_finance_pct / installment_contracts.finance_charge.

/** Flat finance charge for a base amount and interest percentage, rounded to piasters. */
export function financeCharge(base: number, pct: number): number {
  const b = Math.max(Number(base) || 0, 0);
  const p = Math.min(Math.max(Number(pct) || 0, 0), 100);
  return Math.round(b * p) / 100;
}

/** Installment plan preview: interest, total payable and installment amounts (the last absorbs rounding). */
export function installmentPlan(base: number, pct: number, count: number, deduct = 0) {
  const charge = financeCharge(base, pct);
  const total = Math.max((Number(base) || 0) + charge - Math.max(Number(deduct) || 0, 0), 0);
  const n = Math.max(Math.floor(Number(count) || 0), 0);
  const per = n > 0 ? Math.floor((total / n) * 100) / 100 : 0;
  const last = n > 0 ? Math.round((total - per * (n - 1)) * 100) / 100 : 0;
  return { charge, total, count: n, per, last };
}

/** Verified deposits only count toward confirming a reservation. */
export function verifiedDeposit(payments: { amount: number | string; status: string }[]) {
  return payments.filter((p) => p.status === "verified").reduce((s, p) => s + Number(p.amount), 0);
}

export const RESERVATION_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: "مسودة — بانتظار العربون", tone: "warning" },
  confirmed: { label: "مؤكد", tone: "success" },
  expired: { label: "منتهي", tone: "muted" },
  cancelled: { label: "ملغى", tone: "destructive" },
  converted: { label: "تحول لفاتورة", tone: "lime" },
};

export const INVOICE_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  pending_approval: { label: "بانتظار موافقة الخصم", tone: "warning" },
  approved: { label: "معتمدة", tone: "success" },
  cancelled: { label: "ملغاة", tone: "destructive" },
};

export const DELIVERY_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: "لم تُسلّم", tone: "info" },
  delivered: { label: "تم التسليم", tone: "muted" },
};

export const PAYMENT_METHODS: Record<string, string> = {
  cash: "نقدي",
  bank_transfer: "تحويل بنكي",
  instapay: "إنستاباي",
  wallet: "محفظة إلكترونية",
  card: "بطاقة",
};

export const PAYMENT_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  pending_verification: { label: "بانتظار المراجعة", tone: "warning" },
  verified: { label: "مراجَع", tone: "success" },
  void: { label: "ملغى", tone: "destructive" },
};

export const SALE_PAYMENT_TYPES: Record<string, string> = { cash: "كاش", installments: "تقسيط" };

/** Must all be ticked before delivery — same keys enforced by public.deliver_invoice. */
export const DELIVERY_CHECKLIST: { key: string; label: string }[] = [
  { key: "identity_checked", label: "مراجعة بطاقة الرقم القومي للعميل" },
  { key: "unit_inspected", label: "فحص المركبة مع العميل ومطابقة الشاسيه والموتور" },
  { key: "documents_handed", label: "تسليم الفاتورة وأوراق المركبة" },
  { key: "keys_handed", label: "تسليم المفاتيح والملحقات" },
  { key: "customer_signed", label: "توقيع العميل على إقرار الاستلام" },
];

// ---------- Installments, finance, commissions, after-sales, purchases ----------
export const canFinance = (roles: AppRole[]) => hasAny(roles, ["owner", "general_manager", "accountant"]);

export type ScheduleRow = { id: string; seq: number; due_date: string; amount: number | string };
export type ScheduleState = "paid" | "partial" | "overdue" | "due_soon" | "upcoming";
export type AllocatedRow = ScheduleRow & { paid: number; remaining: number; state: ScheduleState; daysLate: number };

/**
 * Allocates money paid toward the current schedule version to the oldest installments first.
 * `today` is a YYYY-MM-DD string (Cairo date). An installment is overdue once its due date has passed unpaid.
 */
export function allocateSchedule(rows: ScheduleRow[], paidToward: number, today: string): AllocatedRow[] {
  let left = Math.max(paidToward, 0);
  const todayMs = Date.parse(today + "T00:00:00Z");
  return [...rows]
    .sort((a, b) => a.seq - b.seq)
    .map((r) => {
      const amount = Number(r.amount);
      const paid = Math.min(left, amount);
      left -= paid;
      const remaining = Math.round((amount - paid) * 100) / 100;
      const dueMs = Date.parse(r.due_date + "T00:00:00Z");
      const daysLate = remaining > 0 && dueMs < todayMs ? Math.round((todayMs - dueMs) / 86_400_000) : 0;
      let state: ScheduleState;
      if (remaining <= 0) state = "paid";
      else if (daysLate > 0) state = "overdue";
      else if (paid > 0) state = "partial";
      else if (dueMs - todayMs <= 7 * 86_400_000) state = "due_soon";
      else state = "upcoming";
      return { ...r, paid, remaining, state, daysLate };
    });
}

/** Aging buckets for overdue installments (days late). */
export function agingBucket(daysLate: number): "0" | "1-30" | "31-60" | "61-90" | "90+" {
  if (daysLate <= 0) return "0";
  if (daysLate <= 30) return "1-30";
  if (daysLate <= 60) return "31-60";
  if (daysLate <= 90) return "61-90";
  return "90+";
}

export const SCHEDULE_STATES: Record<ScheduleState, { label: string; tone: BadgeTone }> = {
  paid: { label: "مسدد", tone: "success" },
  partial: { label: "مسدد جزئيًا", tone: "info" },
  overdue: { label: "متأخر", tone: "destructive" },
  due_soon: { label: "مستحق قريبًا", tone: "warning" },
  upcoming: { label: "قادم", tone: "muted" },
};

/** Cairo calendar date as YYYY-MM-DD. */
export function cairoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const CASHBOX_TYPES: Record<string, string> = { cash: "نقدية", bank: "بنك", wallet: "محافظ" };
export const CASH_MOVEMENT_KINDS: Record<string, string> = {
  expense: "مصروف",
  transfer: "تحويل بين الخزائن",
  owner_draw: "مسحوبات المالك",
  owner_deposit: "إيداع من المالك",
  commission: "صرف عمولات",
  supplier_payment: "سداد مورد",
  adjustment: "فرق جرد",
};
export const EXPENSE_CATEGORIES = ["إيجار", "كهرباء ومياه", "رواتب", "دعاية وإعلانات", "نقل وشحن", "صيانة", "ترخيص وأوراق", "ضيافة", "أخرى"];

/** Commission for one invoice under a rule: % of invoice total + fixed amount per unit. */
export function commissionAmount(total: number, units: number, rule: { pct: number | string; fixed_per_unit: number | string }) {
  return Math.round((total * Number(rule.pct)) / 100 * 100 + Number(rule.fixed_per_unit) * units * 100) / 100;
}

export const PAPERWORK_STATUSES: { value: string; label: string; tone: BadgeTone }[] = [
  { value: "pending", label: "لم تبدأ", tone: "muted" },
  { value: "documents_collected", label: "تم تجميع المستندات", tone: "info" },
  { value: "license_submitted", label: "تم التقديم للمرور", tone: "warning" },
  { value: "plates_issued", label: "صدرت اللوحات والرخصة", tone: "lime" },
  { value: "handed_to_customer", label: "تم التسليم للعميل", tone: "success" },
];
export const CASE_TYPES: Record<string, string> = { complaint: "شكوى", warranty: "ضمان", maintenance: "صيانة", inquiry: "استفسار" };
export const CASE_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  open: { label: "مفتوحة", tone: "warning" },
  in_progress: { label: "جاري العمل", tone: "info" },
  resolved: { label: "تم الحل", tone: "success" },
  closed: { label: "مغلقة", tone: "muted" },
};

/** Warranty is active until delivered date + N months. */
export function warrantyUntil(deliveredAt: string, months: number): Date {
  const d = new Date(deliveredAt);
  d.setMonth(d.getMonth() + months);
  return d;
}

export const PO_STATUSES: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: "مسودة — بانتظار الاعتماد", tone: "warning" },
  approved: { label: "معتمد", tone: "info" },
  partially_received: { label: "استلام جزئي", tone: "lime" },
  received: { label: "تم الاستلام", tone: "success" },
  cancelled: { label: "ملغى", tone: "destructive" },
};

/** Days a unit has been in stock (for slow-moving stock report). */
export function daysInStock(receivedAt: string, now: Date = new Date()) {
  return Math.max(0, Math.floor((now.getTime() - new Date(receivedAt).getTime()) / 86_400_000));
}

/** CSV with BOM so Excel opens Arabic correctly. */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + [headers, ...rows].map((r) => r.map(esc).join(",")).join("\n");
}
