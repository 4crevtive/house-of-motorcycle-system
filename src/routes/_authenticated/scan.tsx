import { createFileRoute, Link } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";
import { CameraOff, CheckCircle2, Keyboard, QrCode, ScanLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PageHeader } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/scan")({
  head: () => ({
    meta: brandPageMeta(
      "مسح المركبات",
      "واجهة مسح شاسيه المركبات بالـ QR أو الباركود — مهيأة للربط ولم تُفعّل بعد.",
    ),
  }),
  component: ScanPage,
});

const PLANNED = [
  { title: "مسح ملصق QR على الشاسيه", text: "قراءة رقم الشاسيه من ملصق الوكيل لفتح ملف الوحدة مباشرة." },
  { title: "قارئ باركود USB", text: "استخدام قارئ الباركود الموجود في المعرض بدل الكتابة اليدوية." },
  { title: "كاميرا الموبايل", text: "مسح سريع للشاسيه أثناء الاستلام أو الفحص أو التسليم." },
  { title: "ربط بالعمليات", text: "استلام وفحص وحجز وبيع وتسليم على نفس رقم الشاسيه الموثّق." },
];

function ScanPage() {
  return (
    <div>
      <PageHeader
        title="مسح المركبات (Scan)"
        description="واجهة قراءة رقم الشاسيه بالـ QR أو الباركود — جاهزة للربط، والمسح نفسه غير مفعّل."
        actions={<Badge variant="warning">غير مفعّل</Badge>}
      />

      <Alert className="mb-6 border-warning/40 bg-warning/5">
        <CameraOff className="h-4 w-4 text-warning" />
        <AlertTitle>المسح غير مفعّل بعد</AlertTitle>
        <AlertDescription>
          هذه الشاشة تم تجهيزها لمسح شاسيه المركبات، لكن الكاميرا وقارئ الباركود لم يتم ربطهما بعد. لا تقرأ هذه
          الصفحة ولا تحفظ أي بيانات، ولن تتغير حالة أي مركبة من هنا. التفعيل بعد اعتماد الإدارة.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel flex min-h-72 flex-col items-center justify-center gap-3 border-dashed p-8 text-center">
          <div className="rounded-full border border-dashed p-6">
            <ScanLine className="h-10 w-10 text-lime" />
          </div>
          <h2 className="font-bold">منطقة الكاميرا / قارئ الباركود</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            عند التفعيل يظهر هنا بث الكاميرا أو مدخل قارئ الـ USB، ويُقرأ رقم الشاسيه تلقائيًا.
          </p>
          <Button disabled title="غير مفعّل">
            <CameraOff /> تشغيل الكاميرا
          </Button>
        </section>

        <section className="panel space-y-4 p-5">
          <h2 className="flex items-center gap-2 font-bold">
            <Keyboard className="h-4 w-4 text-lime" /> الإدخال اليدوي (معاينة)
          </h2>
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="scan-chassis">
              رقم الشاسيه
            </label>
            <Input
              id="scan-chassis"
              dir="ltr"
              disabled
              placeholder="مثال: MD2A11AZ3PCAxxxxx"
              className="font-mono"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled>
              <QrCode /> مسح وفتح الوحدة
            </Button>
            <Button variant="outline" disabled>
              مسح متتابع (جرد)
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            الحقول والأزرار معطّلة عن قصد. سيتم تفعيلها مع ربط المسح بسجل الوحدات.
          </p>
          <div className="border-t pt-4">
            <Button asChild variant="secondary">
              <Link to="/inventory">فتح المخزون بالشاسيه</Link>
            </Button>
          </div>
        </section>
      </div>

      <section className="panel mt-6 p-5">
        <h2 className="mb-4 flex items-center gap-2 font-bold">
          <QrCode className="h-4 w-4 text-lime" /> ما الذي سيتوفر عند التفعيل؟
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {PLANNED.map((item) => (
            <li key={item.title} className="flex gap-3 rounded-lg border p-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime" />
              <div>
                <div className="text-sm font-medium">{item.title}</div>
                <div className="text-xs text-muted-foreground">{item.text}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
