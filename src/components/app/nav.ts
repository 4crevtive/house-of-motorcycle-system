import {
  LayoutDashboard,
  Users,
  Contact,
  CalendarClock,
  Boxes,
  Tags,
  Truck,
  CalendarCheck,
  Receipt,
  CreditCard,
  Landmark,
  Percent,
  Wrench,
  ShoppingCart,
  BarChart3,
  ShieldCheck,
  History,
  Settings2,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { to: string; label: string; icon: LucideIcon; params?: Record<string, string> };
export type NavGroup = { title: string; items: NavItem[]; requires?: "crm" | "inventory" | "audit" | "owner" };

export const PLANNED_MODULES: Record<string, { label: string; phase: string; scope: string[] }> = {


  installments: {
    label: "التقسيط والتحصيل",
    phase: "المرحلة 5",
    scope: ["عقود تقسيط مباشر بجداول مرنة", "دفعات جزئية ومبكرة ومتأخرات", "إعادة جدولة مع حفظ النسخ القديمة"],
  },
  finance: {
    label: "الحسابات والخزائن",
    phase: "المرحلة 5",
    scope: ["دليل حسابات وقيود مزدوجة", "خزائن وإقفال شيفت", "مصروفات ومديونيات"],
  },
  commissions: {
    label: "العمولات",
    phase: "المرحلة 6",
    scope: ["قواعد عمولة بنسخ تاريخية", "استحقاق عند اعتماد البيع", "صرف وتسويات منفصلة"],
  },
  "after-sales": {
    label: "ما بعد البيع والأوراق",
    phase: "المرحلة 6",
    scope: ["متابعة أوراق كل موتوسيكل", "الضمان والشكاوى", "تقييم رضا العملاء"],
  },
  purchases: {
    label: "المشتريات",
    phase: "المرحلة 3",
    scope: ["طلبات وأوامر شراء بموافقة", "استلام جزئي وفواتير موردين", "مرتجعات الموردين"],
  },
  reports: {
    label: "التقارير والتصدير",
    phase: "المرحلة 7",
    scope: ["تقارير المبيعات والأرباح والمخزون الراكد", "Aging للأقساط", "تصدير Excel/CSV/PDF مع سجل"],
  },
};

const planned = (key: string, icon: LucideIcon): NavItem => ({
  to: "/modules/$module",
  params: { module: key },
  label: PLANNED_MODULES[key]?.label ?? key,
  icon,
});

export const NAV: NavGroup[] = [
  { title: "الرئيسية", items: [{ to: "/dashboard", label: "لوحة التحكم", icon: LayoutDashboard }] },
  {
    title: "العملاء CRM",
    requires: "crm",
    items: [
      { to: "/leads", label: "الفرص والعملاء المحتملون", icon: Users },
      { to: "/customers", label: "ملفات العملاء", icon: Contact },
      { to: "/follow-ups", label: "المتابعات", icon: CalendarClock },
    ],
  },
  {
    title: "المخزون",
    items: [
      { to: "/inventory", label: "الوحدات بالشاسيه", icon: Boxes },
      { to: "/catalog", label: "الكتالوج والأسعار", icon: Tags },
      { to: "/suppliers", label: "الموردون", icon: Truck },
    ],
  },
  {
    title: "المبيعات",
    items: [
      { to: "/reservations", label: "الحجوزات والعربون", icon: CalendarCheck },
      { to: "/sales", label: "الفواتير والتسليم", icon: Receipt },
    ],
  },
  {
    title: "المراحل القادمة",
    items: [
      planned("installments", CreditCard),
      planned("finance", Landmark),
      planned("commissions", Percent),
      planned("after-sales", Wrench),
      planned("purchases", ShoppingCart),
      planned("reports", BarChart3),
    ],
  },
  {
    title: "الإدارة",
    requires: "audit",
    items: [
      { to: "/admin/users", label: "المستخدمون والصلاحيات", icon: ShieldCheck },
      { to: "/admin/settings", label: "إعدادات البيع والحجز", icon: Settings2 },
      { to: "/admin/audit", label: "سجل التدقيق", icon: History },
    ],
  },
];
