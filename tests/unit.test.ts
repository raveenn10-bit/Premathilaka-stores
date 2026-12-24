import assert from "node:assert/strict";
import { test } from "node:test";
import { gtinOk, identityKey } from "../lib/identity.ts";
import { allocate, costOf, cumulativeShare, earnedPoints, lineGross, parseCents, parseE5 } from "../lib/money.ts";

test("parseCents reads amounts exactly and refuses guesses", () => {
  assert.equal(parseCents("1,250.50"), 125050); assert.equal(parseCents("Rs. 90.0"), 9000); assert.equal(parseCents("123.98"), 12398); assert.equal(parseCents(411.25), 41125);
  for (const x of ["", "abc", "-5", "1.234", null, "12/50"]) assert.equal(parseCents(x), null);
  assert.equal(parseE5("3.96"), 396000);
});
test("weights and case costs do not drift", () => {
  assert.equal(lineGross(24000, 1250), 30000); assert.equal(lineGross(9999, 333), 3330);
  const e5 = Math.round((100000 * 1e6) / 24000); assert.equal(costOf(e5, 24000), 100000);
});
test("allocate always adds back to the total", () => {
  for (let n = 0; n < 500; n++) {
    const w = Array.from({ length: 1 + (n % 9) }, (_, i) => ((n * 37 + i * 101) % 5000) + 1), t = (n * 7919) % (w.reduce((a, b) => a + b) + 1), r = allocate(t, w);
    assert.equal(r.reduce((a, b) => a + b, 0), t); assert.ok(r.every((v, i) => v >= 0 && v <= w[i]));
  }
});
test("partial returns end at exactly the paid value", () => {
  let paid = 0; for (let i = 1; i <= 3; i++) paid += cumulativeShare(10000, i, 3) - paid; assert.equal(paid, 10000);
});
test("no points are earned until the owner approves a rule", () => {
  const r = { approved: false, earn_spend_cents: 10000, earn_points: 1 };
  assert.equal(earnedPoints(r, 1e6, [100]), 0); assert.equal(earnedPoints({ ...r, approved: true }, 1e6, [150]), 150); assert.equal(earnedPoints({ ...r, approved: true, earn_spend_cents: null }, 1e6, [100]), 0);
});
test("identity keeps distinct products apart, Sinhala included", () => {
  assert.equal(identityKey("Milk PP", "Ritzbury", "45g"), identityKey("milk  pp", "RITZBURY", "45 g"));
  assert.notEqual(identityKey("Milk", "Choco-La", "40g"), identityKey("Milk", "Choco-La", "85g")); assert.notEqual(identityKey("රුලං"), identityKey("කුකීස්")); assert.notEqual(identityKey("Coke", null, "1.5L"), identityKey("Coke", null, "15L"));
});
test("GTIN check digits", () => { assert.ok(gtinOk("4006381333931")); assert.ok(!gtinOk("4006381333932")); assert.ok(gtinOk("96385074")); });

test("labels made in the shop turn back into the same product", async () => {
  const { shopCode, fromShopCode, sameCode } = await import("../lib/instore.ts"), { gtinOk } = await import("../lib/identity.ts"), seen = new Set();
  for (let i = 1; i <= 3000; i++) { const sku = `PREM-${String(i).padStart(4, "0")}`, c = shopCode(sku)!; assert.ok(gtinOk(c) && c.length === 8); assert.equal(fromShopCode(c), sku); seen.add(c); }
  assert.equal(seen.size, 3000); assert.equal(shopCode("ABC-1"), null); assert.equal(fromShopCode("20000000"), null); assert.equal(fromShopCode("4006381333931"), null);
  assert.ok(sameCode("012345678905", "0012345678905")); assert.ok(!sameCode(null, "1")); assert.ok(!sameCode("4006381333931", "4006381333930"));
});
