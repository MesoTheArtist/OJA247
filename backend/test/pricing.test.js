import test from "node:test";
import assert from "node:assert/strict";
import {
  priceCart,
  priceProduct,
  unitDiscount,
  isRunning,
  emailKey,
  normalizeCode,
  startOfDayWAT,
  endOfDayWAT,
} from "../src/services/pricing.js";
import Discount from "../src/models/Discount.js";
import PromoCode from "../src/models/PromoCode.js";
import mongoose from "mongoose";

const NOW = new Date("2026-12-10T12:00:00+01:00");
const window = { startsAt: startOfDayWAT("2026-12-01"), endsAt: endOfDayWAT("2026-12-31"), status: "active" };
const list = (over) => ({ _id: "d1", name: "Festive", type: "percent", value: 10, appliesTo: "all", productIds: [], ...window, ...over });
const code = (over) => ({ code: "save", type: "percent", value: 10, minOrder: 0, ...window, ...over });
const cart = [
  { productId: "p1", unitPrice: 10000, quantity: 2 },
  { productId: "p2", unitPrice: 5000, quantity: 1 },
];

test("dates are checked in Nigerian time, inclusive of the whole last day", () => {
  const d = { ...window };
  assert.equal(isRunning(d, new Date("2026-12-31T23:30:00+01:00")), true);
  assert.equal(isRunning(d, new Date("2027-01-01T00:00:01+01:00")), false);
  assert.equal(isRunning(d, new Date("2026-11-30T23:59:59+01:00")), false);
  assert.equal(isRunning({ ...d, status: "paused" }, NOW), false);
  assert.equal(isRunning({ ...d, status: "ended" }, NOW), false);
});

test("unit discounts are whole naira and never below zero", () => {
  assert.equal(unitDiscount(999, { type: "percent", value: 10 }), 100); // 99.9 rounds to 100
  assert.equal(unitDiscount(1000, { type: "fixed", value: 5000 }), 1000); // capped at the price
  assert.equal(unitDiscount(0, { type: "percent", value: 50 }), 0);
});

test("no discounts: totals are the plain prices and delivery is added", () => {
  const r = priceCart({ items: cart, deliveryFee: 1500, now: NOW });
  assert.equal(r.originalSubtotal, 25000);
  assert.equal(r.subtotal, 25000);
  assert.equal(r.total, 26500);
  assert.equal(r.discountSource, "none");
});

test("a list discount on all products; delivery stays undiscounted", () => {
  const r = priceCart({ items: cart, discounts: [list()], deliveryFee: 1500, now: NOW });
  assert.equal(r.subtotal, 22500);
  assert.equal(r.discountTotal, 2500);
  assert.equal(r.deliveryFee, 1500);
  assert.equal(r.total, 24000);
  assert.equal(r.discountSource, "list");
  assert.deepEqual(r.appliedLists, ["Festive"]);
});

test("a list on chosen products only touches those products", () => {
  const r = priceCart({ items: cart, discounts: [list({ appliesTo: "selected", productIds: ["p2"] })], now: NOW });
  assert.equal(r.lines[0].listUnit, 10000);
  assert.equal(r.lines[1].listUnit, 4500);
  assert.equal(r.subtotal, 24500);
});

test("two lists on one product: the bigger saving wins, never added", () => {
  const a = list({ _id: "a", name: "A", value: 10 });
  const b = list({ _id: "b", name: "B", type: "fixed", value: 2000 }); // 2000 off a 10000 unit beats 10%
  const r = priceCart({ items: [{ productId: "p1", unitPrice: 10000, quantity: 1 }], discounts: [a, b], now: NOW });
  assert.equal(r.lines[0].listUnit, 8000);
  assert.equal(r.subtotal, 8000);
});

test("a list that has not started, has ended or is paused changes nothing", () => {
  const future = list({ startsAt: startOfDayWAT("2027-01-01"), endsAt: endOfDayWAT("2027-01-31") });
  const paused = list({ status: "paused" });
  const r = priceCart({ items: cart, discounts: [future, paused], now: NOW });
  assert.equal(r.subtotal, 25000);
});

test("product card pricing: new price, old price and badge", () => {
  const p = priceProduct("p1", 10000, [list()], NOW);
  assert.deepEqual([p.price, p.originalPrice, p.badge], [9000, 10000, "-10%"]);
  const f = priceProduct("p1", 10000, [list({ type: "fixed", value: 2500 })], NOW);
  assert.deepEqual([f.price, f.badge], [7500, "\u20A62,500 off"]);
  const none = priceProduct("p1", 10000, [], NOW);
  assert.deepEqual([none.price, none.badge], [10000, ""]);
});

test("a promo code covers the whole order (percent)", () => {
  const r = priceCart({ items: cart, promo: code({ value: 20 }), deliveryFee: 1000, now: NOW });
  assert.equal(r.codeStatus, "applied");
  assert.equal(r.subtotal, 20000);
  assert.equal(r.discountTotal, 5000);
  assert.equal(r.total, 21000);
  assert.equal(r.appliedCode, "SAVE");
  assert.equal(r.codeApplied, true);
});

test("a fixed naira code is capped at the order value", () => {
  const r = priceCart({ items: [{ productId: "p1", unitPrice: 1000, quantity: 1 }], promo: code({ type: "fixed", value: 5000 }), now: NOW });
  assert.equal(r.subtotal, 0);
  assert.equal(r.total, 0);
});

test("list discount and code never stack: the lower cart price wins", () => {
  // list 10% = 22500, code 20% on original = 20000 -> code wins
  const codeWins = priceCart({ items: cart, discounts: [list()], promo: code({ value: 20 }), now: NOW });
  assert.equal(codeWins.codeStatus, "applied");
  assert.equal(codeWins.subtotal, 20000);
  assert.equal(codeWins.discountSource, "code");
  assert.deepEqual(codeWins.appliedLists, []);
  // list 30% = 17500, code 20% = 20000 -> list wins, code is NOT used
  const listWins = priceCart({ items: cart, discounts: [list({ value: 30 })], promo: code({ value: 20 }), now: NOW });
  assert.equal(listWins.codeStatus, "not_better");
  assert.equal(listWins.codeApplied, false);
  assert.equal(listWins.subtotal, 17500);
  assert.equal(listWins.discountSource, "list");
  // a tie goes to the list, so the code is not spent for nothing
  const tie = priceCart({ items: cart, discounts: [list({ value: 20 })], promo: code({ value: 20 }), now: NOW });
  assert.equal(tie.codeApplied, false);
});

test("minimum order is checked after list discounts", () => {
  // original 25000, list 10% -> 22500. Minimum 24000 is NOT met even though 25000 >= 24000.
  const r = priceCart({ items: cart, discounts: [list()], promo: code({ value: 50, minOrder: 24000 }), now: NOW });
  assert.equal(r.codeStatus, "below_minimum");
  assert.equal(r.codeShortBy, 1500);
  assert.equal(r.subtotal, 22500);
  // without the list discount the same minimum is met
  const ok = priceCart({ items: cart, promo: code({ value: 50, minOrder: 24000 }), now: NOW });
  assert.equal(ok.codeStatus, "applied");
});

test("an expired or paused code does nothing", () => {
  const expired = code({ startsAt: startOfDayWAT("2026-11-01"), endsAt: endOfDayWAT("2026-11-30") });
  assert.equal(priceCart({ items: cart, promo: expired, now: NOW }).codeStatus, "inactive");
  assert.equal(priceCart({ items: cart, promo: code({ status: "paused" }), now: NOW }).subtotal, 25000);
});

test("rounding is the same on every line and never goes negative", () => {
  const r = priceCart({
    items: [{ productId: "p1", unitPrice: 333, quantity: 3 }],
    discounts: [list({ value: 15 })],
    now: NOW,
  });
  assert.equal(r.lines[0].listUnit, 283); // 333 - round(49.95)
  assert.equal(r.subtotal, 849);
  assert.ok(r.total >= 0);
});

test("email key ignores capitals and spaces; codes ignore case", () => {
  assert.equal(emailKey("  Ada@Gmail.com "), "ada@gmail.com");
  assert.equal(emailKey("ada @gmail.com"), "ada@gmail.com");
  assert.equal(normalizeCode(" festive10 "), "FESTIVE10");
});

// validateSync() skips the models' own rules, so use the full async check.
async function errorsOf(doc) {
  try {
    await doc.validate();
    return {};
  } catch (err) {
    return err.errors || {};
  }
}

test("discount and code models reject bad input", async () => {
  const base = { businessId: new mongoose.Types.ObjectId(), name: "X", value: 10, ...window };
  assert.deepEqual(await errorsOf(new Discount(base)), {});
  assert.ok((await errorsOf(new Discount({ ...base, value: 95 }))).value);
  assert.ok((await errorsOf(new Discount({ ...base, type: "fixed", value: 10.5 }))).value);
  assert.ok((await errorsOf(new Discount({ ...base, startsAt: window.endsAt, endsAt: window.startsAt }))).endsAt);
  assert.ok((await errorsOf(new Discount({ ...base, appliesTo: "selected" }))).productIds);

  const pc = { businessId: new mongoose.Types.ObjectId(), code: "save10", value: 10, maxUses: 50, ...window };
  const ok = new PromoCode(pc);
  assert.deepEqual(await errorsOf(ok), {});
  assert.equal(ok.code, "SAVE10"); // stored in capitals
  assert.ok((await errorsOf(new PromoCode({ ...pc, code: "has space" }))).code);
  assert.ok((await errorsOf(new PromoCode({ ...pc, code: "ab" }))).code);
  assert.ok((await errorsOf(new PromoCode({ ...pc, maxUses: 0 }))).maxUses);
  assert.ok((await errorsOf(new PromoCode({ ...pc, value: 100 }))).value);
});