import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Bike, Boxes, Users, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/amiriya-logo.png.asset.json";
import cover from "@/assets/amiriya-cover.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "العامرية موتو — نظام إدارة المعرض ERP + CRM" },
      {
        name: "description",
        content: "نظام موحد لإدارة العملاء والمتابعات والمخزون برقم الشاسيه لمعرض العامرية موتو.",
      },
      { property: "og:title", content: "العامرية موتو — نظام إدارة المعرض" },
      {
        property: "og:description",
        content: "نظام موحد لإدارة العملاء والمتابعات والمخزون برقم الشاسيه لمعرض العامرية موتو.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const pillars = [
  { icon: Users, title: "العملاء والمتابعات", text: "ملف موحد لكل عميل، مراحل الفرصة، ومتابعات اليوم والمتأخرة." },
  { icon: Boxes, title: "المخزون بالشاسيه", text: "كل مركبة برقم شاسيه وموتور، فحص، مواقع، وسجل حركة كامل." },
  { icon: ShieldCheck, title: "صلاحيات وتدقيق", text: "كل موظف يرى ما يخصه فقط، وكل تعديل حساس مسجل." },
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <img src={logo.url} alt="العامرية موتو" className="h-14 w-14 rounded-lg object-cover" />
        <Button asChild>
          <Link to="/dashboard">
            دخول النظام <ArrowLeft />
          </Link>
        </Button>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-16">
        <section className="panel relative overflow-hidden">
          <img src={cover.url} alt="معرض العامرية موتو" className="h-[340px] w-full object-cover md:h-[420px]" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
          <div className="absolute bottom-0 right-0 p-8">
            <p className="mb-2 inline-flex items-center gap-2 text-sm text-lime">
              <Bike className="h-4 w-4" /> موتوسيكلات • سكوترات • تروسيكلات
            </p>
            <h1 className="text-3xl font-extrabold md:text-5xl">نظام إدارة العامرية موتو</h1>
            <p className="mt-3 max-w-xl text-muted-foreground">
              من أول رسالة على واتساب لحد تسليم الموتوسيكل — كل حاجة في مكان واحد.
            </p>
          </div>
        </section>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          {pillars.map((p) => (
            <div key={p.title} className="panel p-6">
              <p.icon className="h-6 w-6 text-lime" />
              <h2 className="mt-4 text-lg font-bold">{p.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
