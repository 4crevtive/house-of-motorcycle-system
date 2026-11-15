import { QueryClient } from "@tanstack/react-query";
import { createRouter, isRedirect, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { Route as homeRoute } from "@/routes/index";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("opens login first when visiting the home URL", () => {
    const beforeLoad = homeRoute.options.beforeLoad;
    expect(beforeLoad).toBeTypeOf("function");
    if (typeof beforeLoad !== "function") throw new Error("Missing home redirect");
    try {
      Reflect.apply(beforeLoad, undefined, [{}]);
      throw new Error("Home must redirect to login");
    } catch (error) {
      expect(isRedirect(error)).toBe(true);
      if (!isRedirect(error)) throw error;
      expect(error.options.to).toBe("/auth");
      expect(error.options.replace).toBe(true);
    }
  });
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
