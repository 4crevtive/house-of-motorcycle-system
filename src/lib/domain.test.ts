import { describe, expect, it } from "vitest";
import { canSeeCost, followUpState, isCrmUser, normalizePhone, conversionRate } from "./domain";

describe("normalizePhone (duplicate customer detection)", () => {
  it("maps +20 international format to local 01 format", () => {
    expect(normalizePhone("+20 100 819 7908")).toBe("01008197908");
  });
  it("maps 0020 prefix to local format", () => {
    expect(normalizePhone("00201118887197")).toBe("01118887197");
  });
  it("converts Arabic-Indic digits", () => {
    expect(normalizePhone("٠١٠٠٨١٩٧٩٠٨")).toBe("01008197908");
  });
  it("adds the leading zero to a 10-digit mobile", () => {
    expect(normalizePhone("1008197908")).toBe("01008197908");
  });
});

describe("permissions", () => {
  it("moderators cannot see purchase cost", () => {
    expect(canSeeCost(["moderator"])).toBe(false);
  });
  it("sales staff cannot see purchase cost", () => {
    expect(canSeeCost(["sales"])).toBe(false);
  });
  it("accountants can see purchase cost", () => {
    expect(canSeeCost(["accountant"])).toBe(true);
  });
  it("inventory managers are not CRM users", () => {
    expect(isCrmUser(["inventory_manager"])).toBe(false);
  });
});

describe("followUpState (legacy sheet alert column)", () => {
  const now = new Date(2026, 9, 31, 12, 0, 0);
  it("past due pending follow-up is overdue", () => {
    expect(followUpState(new Date(2026, 9, 31, 9, 0), "pending", now)).toBe("overdue");
  });
  it("later today is today", () => {
    expect(followUpState(new Date(2026, 9, 31, 18, 0), "pending", now)).toBe("today");
  });
  it("tomorrow is upcoming", () => {
    expect(followUpState(new Date(2026, 10, 1, 10, 0), "pending", now)).toBe("upcoming");
  });
  it("completed follow-ups have no alert", () => {
    expect(followUpState(new Date(2026, 9, 30), "done", now)).toBeNull();
  });
});

describe("conversion rate", () => {
  it("is won divided by total leads", () => {
    expect(conversionRate(2, 5)).toBe(0.4);
  });
  it("is zero with no leads", () => {
    expect(conversionRate(0, 0)).toBe(0);
  });
});
