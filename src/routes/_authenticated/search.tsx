import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { useQuery } from "@tanstack/react-query";
import { Boxes, Contact, Search, Users } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/search")({
  validateSearch: z.object({ q: z.string().optional().default("") }),
  head: () => ({ meta: brandPageMeta("البحث", "بحث موحد بالاسم والموبايل والشاسيه والموتور ورقم الفرصة.") }),
  component: SearchPage,
});

type Hit = { kind: "customer" | "lead" | "unit"; id: string; title: string; subtitle: string };

const KIND = {
  customer: { label: "عميل", icon: Contact },
  lead: { label: "فرصة", icon: Users },
  unit: { label: "مركبة", icon: Boxes },
} as const;

function SearchPage() {
  const { q } = Route.useSearch();
  const res = useQuery({
    queryKey: ["search", q],
    enabled: q.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("global_search", { q });
      if (error) throw error;
      return (data ?? []) as unknown as Hit[];
    },
  });

  return (
    <div>
      <PageHeader title="نتائج البحث" description={q ? `«${q}»` : "اكتب في خانة البحث بالأعلى"} />
      {res.isLoading ? (
        <Skeleton className="h-60" />
      ) : !res.data || res.data.length === 0 ? (
        <EmptyState icon={Search} title="مفيش نتيجة بالاسم أو الرقم ده" text="جرّب جزء من الاسم، رقم الموبايل، رقم الشاسيه أو الموتور." />
      ) : (
        <ul className="panel divide-y">
          {res.data.map((h) => {
            const K = KIND[h.kind];
            const inner = (
              <>
                <K.icon className="h-5 w-5 text-lime" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{h.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{h.subtitle}</div>
                </div>
                <span className="text-xs text-muted-foreground">{K.label}</span>
              </>
            );
            const cls = "flex items-center gap-3 p-4 hover:bg-accent/20";
            return (
              <li key={h.kind + h.id}>
                {h.kind === "customer" ? (
                  <Link to="/customers/$id" params={{ id: h.id }} className={cls}>{inner}</Link>
                ) : h.kind === "lead" ? (
                  <Link to="/leads/$id" params={{ id: h.id }} className={cls}>{inner}</Link>
                ) : (
                  <Link to="/inventory" search={{ unit: h.id }} className={cls}>{inner}</Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
