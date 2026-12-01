import { createFileRoute, redirect } from "@tanstack/react-router";
import { brandPageMeta } from "@/lib/route-meta";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: brandPageMeta("دخول النظام", "دخول موظفي بيت الموتسيكلات إلى نظام إدارة المعرض."),
  }),
  beforeLoad: () => {
    throw redirect({ to: "/auth", replace: true });
  },
});
