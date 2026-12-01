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
  Building2,
  ScanLine,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  params?: Record<string, string>;
  requires?: "finance" | "stock_buying" | "reports" | "branches";
};
export type NavGroup = { title: string; items: NavItem[]; requires?: "crm" | "inventory" | "audit" | "owner" };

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
      { to: "/scan", label: "مسح المركبات (Scan)", icon: ScanLine, requires: "stock_buying" },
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
    title: "المالية",
    items: [
      { to: "/installments", label: "التقسيط والتحصيل", icon: CreditCard },
      { to: "/finance", label: "الخزائن والمصروفات", icon: Landmark, requires: "finance" },
      { to: "/commissions", label: "العمولات", icon: Percent },
    ],
  },
  {
    title: "التشغيل",
    items: [
      { to: "/after-sales", label: "ما بعد البيع والأوراق", icon: Wrench },
      { to: "/purchases", label: "المشتريات", icon: ShoppingCart, requires: "stock_buying" },
      { to: "/reports", label: "التقارير والتصدير", icon: BarChart3, requires: "reports" },
    ],
  },
  {
    title: "الإدارة",
    requires: "audit",
    items: [
      { to: "/admin/users", label: "المستخدمون والصلاحيات", icon: ShieldCheck },
      { to: "/admin/branches", label: "الفروع", icon: Building2, requires: "branches" },
      { to: "/admin/settings", label: "إعدادات البيع والحجز", icon: Settings2 },
      { to: "/admin/audit", label: "سجل التدقيق", icon: History },
    ],
  },
];
