import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LogOut, Menu, Plus, Search, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABELS } from "@/lib/domain";
import { usePermissions, useSignOut } from "@/lib/session";
import { NAV } from "./nav";
import { NewLeadDialog } from "./NewLeadDialog";
import mark from "@/assets/am-mark.png.asset.json";

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const perms = usePermissions();
  const itemAllowed = (r: (typeof NAV)[number]["items"][number]["requires"]) => {
    if (r === "finance") return perms.canFinance;
    if (r === "stock_buying") return perms.canManageInventory || perms.canSeeCost;
    if (r === "reports") return perms.isManager || perms.canFinance || perms.roles.includes("viewer");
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
    <div className="flex h-full flex-col">
      <Link to="/dashboard" className="flex items-center gap-3 px-5 py-5" onClick={onNavigate}>
        <img src={mark.url} alt="" className="h-8 w-auto" />
        <div className="leading-tight">
          <div className="font-display text-sm font-bold tracking-wide" dir="ltr">
            AL-AMIRIYA <span className="text-lime">MOTO</span>
          </div>
          <div className="text-[11px] text-muted-foreground">نظام الإدارة ERP + CRM</div>
        </div>
      </Link>
      <div className="lime-rule mx-5 opacity-40" />
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="px-3 pb-1.5 text-[11px] font-medium text-muted-foreground/70">{g.title}</div>
            <ul className="space-y-0.5">
              {g.items.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    params={item.params as never}
                    onClick={onNavigate}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    activeProps={{
                      className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium [&>svg]:text-lime",
                    }}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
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
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 border-l border-sidebar-border bg-sidebar lg:block">
        <SidebarContent />
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="right" className="w-72 bg-sidebar p-0">
          <SheetTitle className="sr-only">القائمة</SheetTitle>
          <SidebarContent onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="lg:pr-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur md:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="القائمة">
            <Menu />
          </Button>
          <form
            className="relative max-w-md flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim().length >= 2) navigate({ to: "/search", search: { q: q.trim() } });
            }}
          >
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="بحث بالاسم، الموبايل، الشاسيه، الموتور، رقم الفرصة…"
              className="bg-surface pr-9"
            />
          </form>
          <div className="mr-auto flex items-center gap-2">
            {perms.isCrmUser && (
              <Button onClick={() => setNewLeadOpen(true)} size="sm">
                <Plus /> <span className="hidden sm:inline">عميل جديد</span>
              </Button>
            )}
            <div className="hidden text-left leading-tight md:block">
              <div className="text-sm font-medium">{perms.me?.fullName ?? <Skeleton className="h-4 w-20" />}</div>
              <div className="text-[11px] text-muted-foreground">
                {perms.roles.map((r) => ROLE_LABELS[r]).join(" • ") || "بدون صلاحية"}
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="تسجيل الخروج" title="تسجيل الخروج">
              <LogOut />
            </Button>
          </div>
        </header>

        <main className="p-4 md:p-6">
          {perms.me && !perms.isStaff ? <PendingActivation /> : perms.me ? <Outlet /> : <ShellSkeleton />}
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
        تم إنشاء حسابك بنجاح. يقوم مالك النظام بتحديد دورك (مودريتور، مبيعات، مخزون…) من صفحة المستخدمين والصلاحيات، وبعدها تظهر لك الأقسام المسموح بها.
      </p>
    </div>
  );
}
