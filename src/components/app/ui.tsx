import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { stageMeta, UNIT_STATUSES, followUpState, FOLLOW_UP_LABELS } from "@/lib/domain";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <span
          aria-hidden
          className="mb-2.5 block h-1 w-10 rounded-full bg-gradient-to-l from-brand-light via-brand to-brand-deep shadow-[0_0_14px_rgba(235,100,8,0.65)]"
        />
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-[1.65rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STAT_TONES = {
  default: {
    value: "text-foreground",
    tile: "border-white/10 bg-white/[0.04] text-muted-foreground",
  },
  lime: {
    value: "text-brand-light",
    tile: "border-brand/30 bg-brand/15 text-brand-light",
  },
  warning: {
    value: "text-warning",
    tile: "border-warning/30 bg-warning/15 text-warning",
  },
  destructive: {
    value: "text-destructive",
    tile: "border-destructive/30 bg-destructive/15 text-destructive",
  },
  success: {
    value: "text-success",
    tile: "border-success/30 bg-success/15 text-success",
  },
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  tone?: keyof typeof STAT_TONES;
}) {
  const t = STAT_TONES[tone];
  return (
    <div className="web3-panel web3-panel-hover group relative overflow-hidden p-5">
      <span
        aria-hidden
        className="pointer-events-none absolute -left-10 -top-12 h-24 w-24 rounded-full bg-brand/10 blur-2xl transition-colors group-hover:bg-brand/20"
      />
      <div className="relative flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {Icon && (
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
              t.tile,
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div
        className={cn(
          "relative mt-3 text-right font-display text-2xl font-bold tracking-tight ltr-nums sm:text-[1.65rem]",
          t.value,
        )}
      >
        {value}
      </div>
      {hint && <div className="relative mt-1.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function StageBadge({ stage }: { stage: string }) {
  const m = stageMeta(stage);
  return <Badge variant={m.tone}>{m.label}</Badge>;
}

export function UnitStatusBadge({ status }: { status: string }) {
  const m = UNIT_STATUSES[status] ?? { label: status, tone: "muted" as const };
  return <Badge variant={m.tone}>{m.label}</Badge>;
}

export function FollowUpBadge({ dueAt, status }: { dueAt: string; status: string }) {
  const s = followUpState(dueAt, status);
  if (!s) return <Badge variant="muted">{status === "done" ? "تمت" : "ملغاة"}</Badge>;
  const m = FOLLOW_UP_LABELS[s];
  return <Badge variant={m.tone}>{m.label}</Badge>;
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-14 text-center">
      <span
        aria-hidden
        className="pointer-events-none absolute h-36 w-36 rounded-full bg-brand/10 blur-3xl"
      />
      <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-brand/25 bg-brand/10 text-brand-light shadow-[0_14px_36px_-18px_rgba(235,100,8,0.8)]">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="relative mt-3 font-semibold">{title}</h3>
      {text && <p className="relative mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="relative mt-4">{action}</div>}
    </div>
  );
}

export const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-10 w-full cursor-pointer rounded-xl border border-input bg-black/20 px-3 py-1 text-sm shadow-[inset_0_1px_0_rgba(255,247,240,0.04)] transition-colors focus-visible:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
NativeSelect.displayName = "NativeSelect";

export function FormField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export function TableShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="panel table-shell relative overflow-x-auto">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-brand/30 to-transparent"
      />
      {children}
    </div>
  );
}
