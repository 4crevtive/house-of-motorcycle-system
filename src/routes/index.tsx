import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "دخول النظام — العامرية موتو" },
      { name: "description", content: "دخول موظفي العامرية موتو إلى نظام إدارة المعرض." },
      { property: "og:title", content: "دخول النظام — العامرية موتو" },
      { property: "og:description", content: "دخول موظفي العامرية موتو إلى نظام إدارة المعرض." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/auth", replace: true });
  },
});