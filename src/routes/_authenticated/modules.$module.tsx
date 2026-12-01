import { createFileRoute, notFound, redirect } from "@tanstack/react-router";

// Old "coming soon" links now point at the real sections.
const MOVED = {
  reservations: "/reservations",
  sales: "/sales",
  installments: "/installments",
  finance: "/finance",
  commissions: "/commissions",
  "after-sales": "/after-sales",
  purchases: "/purchases",
  reports: "/reports",
  branches: "/admin/branches",
  scan: "/scan",
} as const;

export const Route = createFileRoute("/_authenticated/modules/$module")({
  beforeLoad: ({ params }) => {
    const to = MOVED[params.module as keyof typeof MOVED];
    if (!to) throw notFound();
    throw redirect({ to, replace: true });
  },
  component: () => null,
});
