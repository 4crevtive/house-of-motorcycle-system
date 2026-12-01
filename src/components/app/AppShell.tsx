import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LogOut, Menu, Plus, Search, Clock, Building2, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/lib/domain";
import { usePermissions, useSignOut } from "@/lib/session";
import { BRAND } from "@/lib/brand";
import { NAV } from "./nav";
import { NewLeadDialog } from "./NewLeadDialog";
import logo from "@/assets/house-of-motorcycle-logo.png";

function initials(name?: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return parts.map((p) => p[0]).join("") || "؟";
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const perms = usePermissions();
  const itemAllowed = (r: (typeof NAV)[number]["items"][number]["requires"]) => {
    if (r === "finance") return perms.canFinance;
    if (r === "stock_buying") return perms.canManageInventory || perms.canSeeCost;
    if (r === "reports")
      return perms.isManager || perms.canFinance || perms.roles.includes("viewer");
    if (r === "branches") return perms.isTopManager;
    return true;
  };
  const groups = NAV.filter((g) => {
    if (g.requires === "crm") return perms.isCrmUser || perms.roles.includes("viewer");
    if (g.requires === "audit") return perms.canSeeAudit;
    return true;
  })
    .map((g) => ({ ...g, items: g.items.filter((i) => itemAllowed(i.requires)) }))
    .filter((g) => g.items.length > 0);
  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-0 h-52 w-52 rounded-full bg-brand/15 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-20 left-0 h-44 w-44 rounded-full bg-brand-deep/10 blur-3xl"
      />

      <Link
        to="/dashboard"
        className="group relative flex items-center gap-3 px-4 pb-4 pt-5"
        onClick={onNavigate}
      >
        <span className="relative shrink-0">
          <span
            aria-hidden
            className="absolute inset-0 rounded-2xl bg-brand/30 blur-xl transition-all duration-300 group-hover:bg-brand/50"
          />
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] shadow-[0_16px_38px_-18px_rgba(235,100,8,0.85)] backdrop-blur">
            <img src={logo} alt={BRAND.nameAr} className="h-9 w-9 object-contain" />
          </span>
        </span>
        <span className="min-w-0 leading-tight">
          <span
            className="block truncate font-display text-[11px] font-bold tracking-[0.16em]"
            dir="ltr"
          >
            {BRAND.wordmarkFirst} <span className="text-brand-light">{BRAND.wordmarkAccent}</span>
          </span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">{BRAND.nameAr}</span>
        </span>
      </Link>

      <div className="brand-rule mx-4 opacity-30" />

      <nav
        aria-label="القائمة الرئيسية"
        className="sidebar-scroll relative flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5"
      >
        {groups.map((g) => (
          <div key={g.title}>
            <div className="mb-1.5 flex items-center gap-2 px-2.5">
              <span className="text-[10px] font-semibold tracking-wide text-muted-foreground/60">
                {g.title}
              </span>
              <span className="h-px flex-1 bg-gradient-to-l from-white/[0.09] via-white/[0.04] to-transparent" />
            </div>
            <ul className="space-y-1">
              {g.items.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    params={item.params as never}
                    onClick={onNavigate}
                    className="nav-item group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-sidebar-foreground/85 transition-all duration-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    activeProps={{
                      className:
                        "nav-item-active bg-gradient-to-l from-brand/25 via-brand/10 to-transparent font-semibold text-foreground shadow-[inset_0_1px_0_rgba(255,247,240,0.06)]",
                    }}
                  >
                    <span className="nav-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-muted-foreground">
                      <item.icon className="h-4 w-4" />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="relative mt-auto border-t border-white/[0.06] px-3 py-3">
        {perms.me?.branch && (
          <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand/10 text-brand-light">
              <Building2 className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-medium">{perms.me.branch.name}</div>
              <div className="truncate text-[10px] text-muted-foreground">
                {perms.roles.map((r) => ROLE_LABELS[r]).join(" · ") || "بدون صلاحية"}
              </div>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-muted-foreground/70">
          <span className="inline-flex items-center gap-1.5">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
            </span>
            متصل
          </span>
          <span dir="ltr" className="tracking-[0.14em]">
            ERP · CRM
          </span>
        </div>
      </div>
    </div>
  );
}

export function AppShell() {
  const perms = usePermissions();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const [q, setQ] = useState("");

  return (
    <div className="app-canvas min-h-screen bg-background">
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 overflow-hidden border-l border-sidebar-border bg-[linear-gradient(180deg,#1b1714_0%,#141210_55%,#0f0d0c_100%)] shadow-[0_0_70px_-24px_rgba(0,0,0,0.95)] lg:block">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-brand/25 to-transparent"
        />
        <SidebarContent />
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="right"
          className="w-72 border-l border-sidebar-border bg-[linear-gradient(180deg,#1b1714_0%,#141210_55%,#0f0d0c_100%)] p-0"
        >
          <SheetTitle className="sr-only">القائمة</SheetTitle>
          <SidebarContent onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="lg:pr-64">
        <header className="sticky top-0 z-20 border-b border-white/[0.06] bg-background/70 backdrop-blur-xl">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-l from-transparent via-brand/25 to-transparent"
          />
          <div className="flex h-16 items-center gap-3 px-4 md:px-6">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="القائمة"
            >
              <Menu />
            </Button>
            <form
              className="relative max-w-md flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim().length >= 2) navigate({ to: "/search", search: { q: q.trim() } });
              }}
            >
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="بحث بالاسم، الموبايل، الشاسيه، الموتور، رقم الفرصة…"
                aria-label="بحث"
                className="h-10 rounded-full border-white/10 bg-white/[0.04] pr-10 shadow-none placeholder:text-muted-foreground/70 focus-visible:border-brand/40 focus-visible:ring-2 focus-visible:ring-brand/25"
              />
            </form>
            <div className="mr-auto flex items-center gap-2">
              {(perms.canManageInventory || perms.canSeeCost) && (
                <Link
                  to="/scan"
                  aria-label="مسح المركبات بالـ QR أو الباركود"
                  title="مسح المركبات — Scan"
                  className="group inline-flex h-9 items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 text-xs font-semibold text-brand-light transition-all duration-200 hover:border-brand/50 hover:bg-brand/20 hover:shadow-[0_10px_26px_-12px_rgba(235,100,8,0.9)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45"
                >
                  <ScanLine className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
                  <span className="hidden sm:inline">Scan</span>
                </Link>
              )}
              {perms.isCrmUser && (
                <Button
                  onClick={() => setNewLeadOpen(true)}
                  size="sm"
                  className="rounded-full shadow-[0_10px_26px_-12px_rgba(235,100,8,0.9)]"
                >
                  <Plus /> <span className="hidden sm:inline">عميل جديد</span>
                </Button>
              )}
              {perms.me?.branch && (
                <div
                  className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-muted-foreground sm:flex"
                  title="الفرع النشط للحساب — تغيير الفرع غير مفعّل حاليًا"
                >
                  <Building2 className="h-3.5 w-3.5 text-brand-light" />
                  <span>{perms.me.branch.name}</span>
                </div>
              )}
              <div className="hidden items-center gap-2.5 md:flex">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-brand/30 bg-brand/15 text-[11px] font-bold text-brand-light shadow-[0_8px_20px_-10px_rgba(235,100,8,0.8)]">
                  {initials(perms.me?.fullName)}
                </div>
                <div className="text-right leading-tight">
                  <div className="text-sm font-medium">
                    {perms.me?.fullName ?? <Skeleton className="h-4 w-20" />}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {perms.roles.map((r) => ROLE_LABELS[r]).join(" • ") || "بدون صلاحية"}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full hover:bg-white/[0.06]"
                onClick={signOut}
                aria-label="تسجيل الخروج"
                title="تسجيل الخروج"
              >
                <LogOut />
              </Button>
            </div>
          </div>
        </header>

        <main className="app-main relative mx-auto w-full max-w-[1600px] p-4 md:p-6">
          {perms.me && !perms.isStaff ? (
            <PendingActivation />
          ) : perms.me ? (
            <Outlet />
          ) : (
            <ShellSkeleton />
          )}
        </main>
      </div>

      <NewLeadDialog open={newLeadOpen} onOpenChange={setNewLeadOpen} />
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    </div>
  );
}

function PendingActivation() {
  return (
    <div className="mx-auto mt-16 max-w-md panel p-8 text-center">
      <Clock className="mx-auto h-10 w-10 text-lime" />
      <h1 className="mt-4 text-xl font-bold">حسابك بانتظار التفعيل</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        تم إنشاء حسابك بنجاح. يقوم مالك النظام بتحديد دورك (مودريتور، مبيعات، مخزون…) من صفحة
        المستخدمين والصلاحيات، وبعدها تظهر لك الأقسام المسموح بها.
      </p>
    </div>
  );
}
