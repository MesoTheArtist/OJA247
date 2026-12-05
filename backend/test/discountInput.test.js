import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { parseWindow, stateOf, toYmdWAT, cleanDiscountInput, cleanCodeInput } from "../src/services/discountInput.js";
import { applySalePrices } from "../src/services/productPricing.js";
import { startOfDayWAT, endOfDayWAT } from "../src/services/pricing.js";

const NOW = new Date("2026-12-10T12:00:00+01:00");
const dates = { startDate: "2026-12-01", endDate: "2026-12-31" };
const okId = () => String(new mongoose.Types.ObjectId());

test("dates: whole days in Nigerian time, and bad dates are refused", () => {
  const w = parseWindow(dates);
  assert.equal(w.startsAt.toISOString(), "2026-11-30T23:00:00.000Z");
  assert.equal(w.endsAt.toISOString(), "2026-12-31T22:59:59.999Z");
  assert.match(parseWindow({ startDate: "2026-12-31", endDate: "2026-12-01" }).error, /can't be before/);
  assert.match(parseWindow({ startDate: "2026-02-31", endDate: "2026-03-05" }).error, /real date/);
  assert.match(parseWindow({ startDate: "", endDate: "2026-12-01" }).error, /Choose a start date/);
  assert.equal(parseWindow({ startDate: "2026-12-05", endDate: "2026-12-05" }).error, undefined); // one-day sale
});

test("a stored window turns back into the same dates", () => {
  const w = parseWindow(dates);
  assert.equal(toYmdWAT(w.startsAt), "2026-12-01");
  assert.equal(toYmdWAT(w.endsAt), "2026-12-31");
});

test("state shown to the vendor", () => {
  const base = { status: "active", startsAt: startOfDayWAT("2026-12-01"), endsAt: endOfDayWAT("2026-12-31") };
  assert.equal(stateOf(base, NOW), "running");
  assert.equal(stateOf({ ...base, startsAt: startOfDayWAT("2027-01-01"), endsAt: endOfDayWAT("2027-01-05") }, NOW), "scheduled");
  assert.equal(stateOf({ ...base, startsAt: startOfDayWAT("2026-11-01"), endsAt: endOfDayWAT("2026-11-05") }, NOW), "expired");
  assert.equal(stateOf({ ...base, status: "paused" }, NOW), "paused");
  assert.equal(stateOf({ ...base, status: "ended" }, NOW), "ended");
});

test("discount form: good input and friendly errors", () => {
  const good = cleanDiscountInput({ name: " Festive sale ", value: "15", ...dates });
  assert.equal(good.data.name, "Festive sale");
  assert.equal(good.data.type, "percent");
  assert.equal(good.data.value, 15);
  assert.equal(good.data.appliesTo, "all");

  assert.match(cleanDiscountInput({ value: 10, ...dates }).error, /name/);
  assert.match(cleanDiscountInput({ name: "X", value: 95, ...dates }).error, /between 1 and 90/);
  assert.match(cleanDiscountInput({ name: "X", value: 0, ...dates }).error, /between 1 and 90/);
  assert.match(cleanDiscountInput({ name: "X", type: "fixed", value: 10.5, ...dates }).error, /whole naira/);
  assert.match(cleanDiscountInput({ name: "X", value: 10, appliesTo: "selected", productIds: [], ...dates }).error, /at least one product/);
  assert.match(cleanDiscountInput({ name: "X", value: 10, appliesTo: "selected", productIds: ["nope"], ...dates }).error, /not valid/);
  const a = okId();
  const sel = cleanDiscountInput({ name: "X", value: 10, appliesTo: "selected", productIds: [a, a], ...dates });
  assert.deepEqual(sel.data.productIds, [a]); // duplicates removed
});

test("promo code form: good input and friendly errors", () => {
  const good = cleanCodeInput({ code: " festive10 ", value: 10, maxUses: 50, ...dates });
  assert.equal(good.data.code, "FESTIVE10");
  assert.equal(good.data.minOrder, 0);
  assert.equal(cleanCodeInput({ code: "SAVE", type: "fixed", value: 500, maxUses: 5, minOrder: "20000", ...dates }).data.minOrder, 20000);

  assert.match(cleanCodeInput({ code: "no way", value: 10, maxUses: 5, ...dates }).error, /no spaces/);
  assert.match(cleanCodeInput({ code: "ab", value: 10, maxUses: 5, ...dates }).error, /3 to 20/);
  assert.match(cleanCodeInput({ code: "SAVE", value: 10, maxUses: 0, ...dates }).error, /at least 1/);
  assert.match(cleanCodeInput({ code: "SAVE", value: 10, maxUses: 5, minOrder: -1, ...dates }).error, /minimum order/);
  assert.match(cleanCodeInput({ code: "SAVE", value: 100, maxUses: 5, ...dates }).error, /between 1 and 90/);
});

test("product responses keep price and add salePrice, onSale and a badge", () => {
  const biz = "b1";
  const discounts = new Map([[biz, [{ _id: "d1", name: "Festive", type: "percent", value: 10, appliesTo: "all", productIds: [], status: "active", startsAt: startOfDayWAT("2026-12-01"), endsAt: endOfDayWAT("2026-12-31") }]]]);
  const products = [
    { _id: "p1", price: 10000, businessId: { _id: biz, name: "Shop" } }, // populated
    { _id: "p2", price: 2000, businessId: "other" }, // no discount in that store
  ];
  const [a, b] = applySalePrices(products, discounts, NOW);
  assert.deepEqual([a.price, a.salePrice, a.onSale, a.discountBadge], [10000, 9000, true, "-10%"]);
  assert.deepEqual([b.price, b.salePrice, b.onSale, b.discountBadge], [2000, 2000, false, ""]);
  assert.equal(a.businessId.name, "Shop"); // the rest of the product is untouched
});