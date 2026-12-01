import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Contact, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, NativeSelect, PageHeader, TableShell } from "@/components/app/ui";
import { CustomerQuickAdd } from "@/components/app/CustomerQuickAdd";
import { CUSTOMER_TYPES, formatDate, normalizePhone } from "@/lib/domain";
import { usePermissions } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/customers/")({
  head: () => ({
    meta: brandPageMeta("ملفات العملاء", "كل ملفات العملاء وتواصلهم وفرصهم المفتوحة."),
  }),
  component: CustomersPage,
});

function CustomersPage() {
  const perms = usePermissions();
  const navigate = useNavigate({ from: "/customers/" });
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const customers = useQuery({
    queryKey: ["customers", "list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customers")
        .select(
          "id, customer_code, full_name, city, customer_type, created_at, customer_contacts(contact_value), leads(id, stage)",
        )
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });

  const rows = useMemo(() => {
    const nq = normalizePhone(q);
    return (customers.data ?? []).filter((c) => {
      if (type && c.customer_type !== type) return false;
      if (!q) return true;
      return (
        c.full_name.includes(q) ||
        c.customer_code.toLowerCase().includes(q.toLowerCase()) ||
        (!!nq &&
          nq.length >= 3 &&
          c.customer_contacts.some((cc) => (normalizePhone(cc.contact_value) ?? "").includes(nq)))
      );
    });
  }, [customers.data, q, type]);

  return (
    <div>
      <PageHeader
        title="ملفات العملاء"
        description="سجل واحد لكل عميل مهما تعددت الفرص أو أرقام الهاتف"
        actions={
          perms.isCrmUser && (
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus /> عميل جديد
            </Button>
          )
        }
      />
      <div className="filter-bar mb-4 grid gap-2 sm:grid-cols-3">
        <Input
          placeholder="بحث بالاسم أو الرقم أو كود العميل"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="sm:col-span-2"
        />
        <NativeSelect value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">كل الأنواع</option>
          {Object.entries(CUSTOMER_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
      </div>
      {customers.isLoading ? (
        <Skeleton className="h-72" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Contact}
          title="لا يوجد عملاء"
          text="العملاء يتم إنشاؤهم تلقائيًا عند تسجيل أول فرصة."
        />
      ) : (
        <TableShell>
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-right">
                <th className="p-3 font-medium">الكود</th>
                <th className="p-3 font-medium">الاسم</th>
                <th className="p-3 font-medium">الهاتف</th>
                <th className="p-3 font-medium">المدينة</th>
                <th className="p-3 font-medium">النوع</th>
                <th className="p-3 font-medium">الفرص</th>
                <th className="p-3 font-medium">مشتريات</th>
                <th className="p-3 font-medium">منذ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr
                  key={c.id}
                  className="cursor-pointer border-t hover:bg-accent/20"
                  onClick={() => navigate({ to: "/customers/$id", params: { id: c.id } })}
                >
                  <td className="p-3 font-mono text-xs">
                    <Link
                      to="/customers/$id"
                      params={{ id: c.id }}
                      className="text-lime hover:underline"
                    >
                      {c.customer_code}
                    </Link>
                  </td>
                  <td className="p-3 font-medium">{c.full_name}</td>
                  <td className="p-3 ltr-nums">
                    {c.customer_contacts.map((x) => x.contact_value).join(" / ")}
                  </td>
                  <td className="p-3">{c.city ?? "—"}</td>
                  <td className="p-3">
                    <Badge variant={c.customer_type === "regular" ? "lime" : "muted"}>
                      {CUSTOMER_TYPES[c.customer_type]}
                    </Badge>
                  </td>
                  <td className="p-3 ltr-nums">{c.leads.length}</td>
                  <td className="p-3 ltr-nums">
                    {c.leads.filter((l) => l.stage === "won").length}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">{formatDate(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      )}

      <CustomerQuickAdd
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(c) => navigate({ to: "/customers/$id", params: { id: c.id } })}
      />
    </div>
  );
}
