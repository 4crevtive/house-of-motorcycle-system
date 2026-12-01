import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Columns3, List, Users, Phone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, NativeSelect, PageHeader, StageBadge, TableShell } from "@/components/app/ui";
import { StageChanger } from "@/components/app/StageChanger";
import {
  LEAD_SOURCES,
  LEAD_STAGES,
  CUSTOMER_TYPES,
  formatDateTime,
  normalizePhone,
  isCrmUser,
} from "@/lib/domain";
import { usePermissions, useStaff, useStaffName } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/leads/")({
  head: () => ({
    meta: brandPageMeta("الفرص والعملاء المحتملون", "فرص البيع ومراحلها والموظف المسؤول عنها."),
  }),
  component: LeadsPage,
});

function useLeads() {
  return useQuery({
    queryKey: ["leads", "list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select(
          "id, lead_number, stage, source, priority, owner_user_id, created_at, sale_value, customers(id, full_name, customer_type, customer_contacts(contact_value, is_primary))",
        )
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

function LeadsPage() {
  const perms = usePermissions();
  const { data: staff } = useStaff();
  const staffName = useStaffName();
  const leads = useLeads();
  const [view, setView] = useState<"board" | "list">("board");
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [source, setSource] = useState("");
  const [owner, setOwner] = useState("");

  const filtered = useMemo(() => {
    const nq = normalizePhone(q);
    return (leads.data ?? []).filter((l) => {
      if (stage && l.stage !== stage) return false;
      if (source && l.source !== source) return false;
      if (owner && l.owner_user_id !== owner) return false;
      if (q) {
        const name = l.customers?.full_name ?? "";
        const phones = (l.customers?.customer_contacts ?? []).map(
          (c) => normalizePhone(c.contact_value) ?? "",
        );
        const hit =
          name.includes(q) ||
          l.lead_number.toLowerCase().includes(q.toLowerCase()) ||
          (!!nq && nq.length >= 3 && phones.some((p) => p.includes(nq)));
        if (!hit) return false;
      }
      return true;
    });
  }, [leads.data, q, stage, source, owner]);

  const canEdit = (ownerId: string) =>
    perms.isManager || (perms.isCrmUser && ownerId === perms.me?.id);

  return (
    <div>
      <PageHeader
        title="الفرص والعملاء المحتملون"
        description={perms.isManager ? "كل الفرص في المعرض" : "الفرص المسندة إليك"}
        actions={
          <div className="flex rounded-lg border p-0.5">
            <Button
              size="sm"
              variant={view === "board" ? "secondary" : "ghost"}
              onClick={() => setView("board")}
            >
              <Columns3 /> لوحة المراحل
            </Button>
            <Button
              size="sm"
              variant={view === "list" ? "secondary" : "ghost"}
              onClick={() => setView("list")}
            >
              <List /> قائمة
            </Button>
          </div>
        }
      />

      <div className="filter-bar mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          placeholder="بحث بالاسم أو الرقم أو رقم الفرصة"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <NativeSelect value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">كل المراحل</option>
          {LEAD_STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">كل المصادر</option>
          {Object.entries(LEAD_SOURCES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
        {perms.isManager && (
          <NativeSelect value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">كل الموظفين</option>
            {(staff ?? [])
              .filter((s) => isCrmUser(s.roles))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name || s.email}
                </option>
              ))}
          </NativeSelect>
        )}
      </div>

      {leads.isLoading ? (
        <Skeleton className="h-96" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="لا توجد فرص"
          text="استخدم زر «عميل جديد» لتسجيل أول عميل."
        />
      ) : view === "board" ? (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {LEAD_STAGES.map((s) => {
            const items = filtered.filter((l) => l.stage === s.value);
            return (
              <div key={s.value} className="w-72 shrink-0 rounded-xl border bg-surface/50 p-2">
                <div className="flex items-center justify-between px-2 py-2">
                  <StageBadge stage={s.value} />
                  <span className="text-xs text-muted-foreground ltr-nums">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.slice(0, 60).map((l) => {
                    const phone =
                      l.customers?.customer_contacts?.find((c) => c.is_primary)?.contact_value ??
                      l.customers?.customer_contacts?.[0]?.contact_value;
                    return (
                      <div
                        key={l.id}
                        className="rounded-lg border bg-card p-3 transition-colors hover:border-lime/40"
                      >
                        <Link to="/leads/$id" params={{ id: l.id }} className="block">
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-medium leading-snug">{l.customers?.full_name}</div>
                            {l.priority === "high" && <Badge variant="destructive">عاجل</Badge>}
                          </div>
                          {phone && (
                            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                              <Phone className="h-3 w-3" />{" "}
                              <span className="ltr-nums">{phone}</span>
                            </div>
                          )}
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                            <Badge variant="muted">{LEAD_SOURCES[l.source]}</Badge>
                            <Badge variant="muted">
                              {CUSTOMER_TYPES[l.customers?.customer_type ?? ""]}
                            </Badge>
                          </div>
                          <div className="mt-2 text-[11px] text-muted-foreground">
                            {staffName(l.owner_user_id)}
                          </div>
                        </Link>
                        <div className="mt-2">
                          <StageChanger
                            leadId={l.id}
                            stage={l.stage}
                            disabled={!canEdit(l.owner_user_id)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">رقم</th>
                <th className="p-3 font-medium">العميل</th>
                <th className="p-3 font-medium">الهاتف</th>
                <th className="p-3 font-medium">المصدر</th>
                <th className="p-3 font-medium">المسؤول</th>
                <th className="p-3 font-medium">المرحلة</th>
                <th className="p-3 font-medium">تاريخ الدخول</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="p-3 font-mono text-xs">
                    <Link
                      to="/leads/$id"
                      params={{ id: l.id }}
                      className="text-lime hover:underline"
                    >
                      {l.lead_number}
                    </Link>
                  </td>
                  <td className="p-3 font-medium">{l.customers?.full_name}</td>
                  <td className="p-3 ltr-nums">
                    {l.customers?.customer_contacts?.[0]?.contact_value}
                  </td>
                  <td className="p-3">{LEAD_SOURCES[l.source]}</td>
                  <td className="p-3">{staffName(l.owner_user_id)}</td>
                  <td className="p-3">
                    <StageChanger
                      leadId={l.id}
                      stage={l.stage}
                      disabled={!canEdit(l.owner_user_id)}
                    />
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {formatDateTime(l.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}
    </div>
  );
}
