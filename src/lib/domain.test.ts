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

import { discountLimitPct, invoiceApproval, invoiceBalance, invoiceTotals, settingsFromRows, verifiedDeposit, canVerifyPayments, canCollect } from "./domain";

const settings = settingsFromRows([
  { key: "deposit_min_amount", value: 2000 },
  { key: "reservation_days", value: 3 },
  { key: "discount_limit_sales_manager_pct", value: 5 },
  { key: "discount_limit_sales_pct", value: 2 },
  { key: "discount_limit_moderator_pct", value: 1 },
]);
const line = (unitPrice: number, listPrice = 100000, minimumPrice: number | null = 90000) => ({ listPrice, minimumPrice, unitPrice });

describe("discount limits and approval", () => {
  it("sales staff limit comes from settings (2%)", () => {
    expect(discountLimitPct(["sales"], settings)).toBe(2);
  });
  it("owner has no discount limit", () => {
    expect(discountLimitPct(["owner"], settings)).toBe(100);
  });
  it("sales staff discount within 2% is auto-approved", () => {
    expect(invoiceApproval(["sales"], settings, [line(98000)]).needsApproval).toBe(false);
  });
  it("sales staff discount above 2% needs approval", () => {
    expect(invoiceApproval(["sales"], settings, [line(97000)]).needsApproval).toBe(true);
  });
  it("price under the model minimum needs approval even for a sales manager", () => {
    expect(invoiceApproval(["sales_manager"], { ...settings, discount_limit_sales_manager_pct: 50 }, [line(85000)]).needsApproval).toBe(true);
  });
  it("general manager never needs approval", () => {
    expect(invoiceApproval(["general_manager"], settings, [line(50000)]).needsApproval).toBe(false);
  });
});

describe("invoice money", () => {
  it("totals discount across multiple units", () => {
    expect(invoiceTotals([line(98000), line(99000)])).toMatchObject({ subtotal: 200000, total: 197000, discount: 3000 });
  });
  it("balance subtracts the deposit once and ignores void receipts", () => {
    expect(invoiceBalance(100000, 5000, [{ amount: 20000, status: "verified" }, { amount: 10000, status: "void" }])).toBe(75000);
  });
  it("only verified deposits count toward confirming a reservation", () => {
    expect(verifiedDeposit([{ amount: 2000, status: "verified" }, { amount: 1000, status: "pending_verification" }])).toBe(2000);
  });
});

describe("payment permissions", () => {
  it("collections staff can take payments but not verify them", () => {
    expect([canCollect(["collections"]), canVerifyPayments(["collections"])]).toEqual([true, false]);
  });
  it("accountants verify payments", () => {
    expect(canVerifyPayments(["accountant"])).toBe(true);
  });
});

import {
  agingBucket,
  allocateSchedule,
  commissionAmount,
  financeCharge,
  installmentPlan,
} from "./domain";

describe("installment schedule allocation", () => {
  const rows = [
    { id: "a", seq: 1, due_date: "2026-09-01", amount: 1000 },
    { id: "b", seq: 2, due_date: "2026-10-01", amount: 1000 },
    { id: "c", seq: 3, due_date: "2026-12-01", amount: 1000 },
  ];
  it("payments go to the oldest installment first", () => {
    const r = allocateSchedule(rows, 1500, "2026-10-31");
    expect(r.map((x) => x.remaining)).toEqual([0, 500, 1000]);
  });
  it("an unpaid installment past its due date is overdue with days late", () => {
    const r = allocateSchedule(rows, 1000, "2026-10-31");
    expect([r[1]?.state, r[1]?.daysLate]).toEqual(["overdue", 30]);
  });
  it("aging buckets follow 1-30 / 31-60 / 61-90 / 90+", () => {
    expect([agingBucket(30), agingBucket(31), agingBucket(91)]).toEqual(["1-30", "31-60", "90+"]);
  });
});

describe("commission", () => {
  it("is percent of invoice total plus fixed per unit", () => {
    expect(commissionAmount(50000, 2, { pct: 1, fixed_per_unit: 100 })).toBe(700);
  });
});

describe("installment interest", () => {
  it("computes a flat finance charge rounded to piasters", () => {
    expect(financeCharge(100000, 12)).toBe(12000);
    expect(financeCharge(99000, 7.5)).toBe(7425);
  });
  it("builds a plan whose installments add up to principal + interest", () => {
    const p = installmentPlan(100000, 10, 12);
    expect([p.charge, p.total, p.count]).toEqual([10000, 110000, 12]);
    expect(p.per).toBe(9166.66);
    expect(Math.round((p.per * 11 + p.last) * 100) / 100).toBe(110000);
  });
  it("never returns negative amounts or a zero count", () => {
    expect(financeCharge(-5, -10)).toBe(0);
    expect(installmentPlan(5000, 5, 0)).toMatchObject({ count: 0, per: 0, last: 0 });
  });
});
