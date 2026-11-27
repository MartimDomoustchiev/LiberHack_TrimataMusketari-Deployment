import { describe, expect, it } from "vitest";
import { addPeriod, billingMode, demoSubId, parseDemoSub, settleDemo } from "@/lib/billing-demo";

describe("billingMode", () => {
  it("is demo without a Stripe key, or when asked", () => {
    expect(billingMode({})).toBe("demo");
    expect(billingMode({ STRIPE_SECRET_KEY: "" })).toBe("demo");
    expect(billingMode({ STRIPE_SECRET_KEY: "sk_test_x", BILLING_MODE: "demo" })).toBe("demo");
  });
  it("is stripe when a key is set", () => {
    expect(billingMode({ STRIPE_SECRET_KEY: "sk_test_x" })).toBe("stripe");
  });
});

describe("demo subscription marker", () => {
  it("round-trips", () => {
    expect(parseDemoSub(demoSubId("monthly"))).toEqual({ interval: "monthly", ending: false });
    expect(parseDemoSub(demoSubId("yearly", true))).toEqual({ interval: "yearly", ending: true });
  });
  it("ignores real Stripe ids and junk", () => {
    for (const v of ["sub_123", "", null, undefined, "demo:weekly", "demo:monthly:ending:x"]) expect(parseDemoSub(v)).toBeNull();
  });
});

describe("settleDemo", () => {
  const now = new Date("2026-11-27T12:00:00Z");
  it("keeps Premium while the period runs", () => {
    const end = new Date("2026-12-10T00:00:00Z");
    expect(settleDemo({ interval: "monthly", ending: false }, end, now)).toEqual({ plan: "premium", renewsAt: end });
    expect(settleDemo({ interval: "monthly", ending: true }, end, now)).toEqual({ plan: "premium", renewsAt: end });
  });
  it("renews a running subscription when the period is over", () => {
    const r = settleDemo({ interval: "monthly", ending: false }, new Date("2026-11-20T00:00:00Z"), now);
    expect(r.plan).toBe("premium");
    expect(r.renewsAt!.getTime()).toBeGreaterThan(now.getTime());
    expect(r.renewsAt!.getTime() - addPeriod(new Date("2026-11-20T00:00:00Z"), "monthly").getTime()).toBe(0);
  });
  it("catches up when several periods passed", () => {
    const r = settleDemo({ interval: "monthly", ending: false }, new Date("2026-06-01T00:00:00Z"), now);
    expect(r.renewsAt!.getTime()).toBeGreaterThan(now.getTime());
  });
  it("lets a cancelled subscription lapse to free", () => {
    expect(settleDemo({ interval: "yearly", ending: true }, new Date("2026-11-20T00:00:00Z"), now)).toEqual({ plan: "free", renewsAt: null });
  });
});
