import { BRAND } from "./brand";

/** Build the page metadata for a route with the shared brand title/social copy. */
export function brandPageMeta(title: string, description: string, extra: Record<string, string>[] = []) {
  const brandedTitle = `${title} — ${BRAND.nameAr}`;

  return [
    { title: brandedTitle },
    { name: "description", content: description },
    { property: "og:title", content: brandedTitle },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    ...extra,
  ];
}
