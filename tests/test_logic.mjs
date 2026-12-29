import assert from "node:assert";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const CC = require("../logic.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok -", name); }

const today = new Date(Date.UTC(2026, 11, 25)); // 2026-12-25

check("daysLeft basic", () => {
  assert.equal(CC.daysLeft("2026-12-25", today), 0);
  assert.equal(CC.daysLeft("2027-01-01", today), 7);
  assert.equal(CC.daysLeft("2026-12-24", today), -1);
  assert.equal(CC.daysLeft("", today), null);
  assert.equal(CC.daysLeft("2026-02-30", today), null);
});

check("urgency bands", () => {
  assert.equal(CC.urgency(-1), "expired");
  assert.equal(CC.urgency(0), "critical");
  assert.equal(CC.urgency(7), "critical");
  assert.equal(CC.urgency(8), "soon");
  assert.equal(CC.urgency(30), "soon");
  assert.equal(CC.urgency(31), "safe");
  assert.equal(CC.urgency(null), "unknown");
});

check("validateCredit", () => {
  assert.deepEqual(CC.validateCredit({ name: "A", amount: 5, unit: "USD", expiry: "2027-01-01" }), []);
  assert.ok(CC.validateCredit({ name: "", amount: -1, unit: "", expiry: "nope" }).length >= 4);
});

check("sortByExpiry puts soonest first, no-expiry last", () => {
  const sorted = CC.sortByExpiry([
    { name: "noexp", amount: 1, unit: "x", expiry: "" },
    { name: "later", amount: 1, unit: "x", expiry: "2027-06-01" },
    { name: "soon", amount: 1, unit: "x", expiry: "2026-12-30" }
  ], today);
  assert.deepEqual(sorted.map(c => c.name), ["soon", "later", "noexp"]);
});

check("summarize counts and unit totals exclude expired", () => {
  const s = CC.summarize([
    { name: "a", amount: 110, unit: "USD", expiry: "2026-12-31" },
    { name: "b", amount: 50, unit: "USD", expiry: "2026-12-01" },
    { name: "c", amount: 10, unit: "credits", expiry: "" }
  ], today);
  assert.equal(s.total, 3);
  assert.equal(s.critical, 1);
  assert.equal(s.expired, 1);
  assert.equal(s.unknown, 1);
  assert.equal(s.byUnit.USD, 110);
});

check("exactFit finds the 110 = 100 + 10 combination", () => {
  const plan = CC.exactFit(110, [
    { name: "db", price: 100 }, { name: "ai", price: 10 },
    { name: "obj", price: 35 }, { name: "out", price: 35 }, { name: "flow", price: 10 }
  ]);
  assert.equal(plan.total, 110);
  assert.equal(plan.leftover, 0);
});

check("exactFit never exceeds balance and handles cents", () => {
  const plan = CC.exactFit(19.99, [
    { name: "a", price: 9.99 }, { name: "b", price: 9.99 }, { name: "c", price: 15 }
  ]);
  assert.equal(plan.total, 19.98);
  assert.ok(plan.total <= 19.99);
});

check("exactFit edge cases", () => {
  assert.equal(CC.exactFit(0, [{ name: "a", price: 1 }]).total, 0);
  assert.equal(CC.exactFit(50, []).total, 0);
  assert.equal(CC.exactFit(50, [{ name: "big", price: 999 }]).items.length, 0);
});

check("parseImport accepts array and wrapper, reports bad items", () => {
  const r1 = CC.parseImport('[{"name":"A","amount":5,"unit":"USD"}]');
  assert.equal(r1.credits.length, 1);
  const r2 = CC.parseImport('{"credits":[{"name":"B","amount":2,"unit":"credits","expiry":"2027-01-18"}]}');
  assert.equal(r2.credits.length, 1);
  const r3 = CC.parseImport('[{"name":"","amount":-3,"unit":""}]');
  assert.equal(r3.credits.length, 0);
  assert.equal(r3.errors.length, 1);
  assert.equal(CC.parseImport("not json").errors.length, 1);
});

check("exactFit refuses oversized balance instead of allocating a huge DP table", () => {
  const r = CC.exactFit(1e12, [{ name: "a", price: 1 }]);
  assert.ok(r.error);
  assert.equal(r.items.length, 0);
  assert.ok(CC.exactFit(50000, [{ name: "a", price: 1 }]).total >= 0);
});

check("parseImport caps item count and field length, regenerates unsafe ids", () => {
  const many = JSON.stringify(Array.from({ length: 1001 }, () => ({ name: "A", amount: 1, unit: "USD" })));
  assert.equal(CC.parseImport(many).credits.length, 0);
  const long = JSON.stringify([{ name: "x".repeat(201), amount: 1, unit: "USD" }]);
  assert.equal(CC.parseImport(long).credits.length, 0);
  const badId = CC.parseImport('[{"id":"<script>","name":"A","amount":1,"unit":"USD"}]');
  assert.equal(badId.credits.length, 1);
  assert.match(badId.credits[0].id, /^[A-Za-z0-9_-]{1,64}$/);
  const goodId = CC.parseImport('[{"id":"keep-me_1","name":"A","amount":1,"unit":"USD"}]');
  assert.equal(goodId.credits[0].id, "keep-me_1");
});

console.log(`\n${passed} tests passed`);
