import test from "node:test";
import assert from "node:assert/strict";
import { codeProblem, discountLabel } from "../src/services/promoCodeUsage.js";
import { startOfDayWAT, endOfDayWAT } from "../src/services/pricing.js";

const NOW = new Date("2026-12-10T12:00:00+01:00");
const good = {
  status: "active",
  startsAt: startOfDayWAT("2026-12-01"),
  endsAt: endOfDayWAT("2026-12-31"),
  maxUses: 5,
  usedCount: 2,
};

test("a running code with slots left has no problem", () => {
  assert.equal(codeProblem(good, NOW), "");
});

test("each way a code can fail gives the shopper a clear sentence", () => {
  assert.match(codeProblem(null, NOW), /isn't valid for this store/);
  assert.match(codeProblem({ ...good, status: "paused" }, NOW), /paused/);
  assert.match(codeProblem({ ...good, status: "ended" }, NOW), /ended/);
  assert.match(codeProblem({ ...good, startsAt: startOfDayWAT("2027-01-01"), endsAt: endOfDayWAT("2027-01-31") }, NOW), /isn't active yet/);
  assert.match(codeProblem({ ...good, startsAt: startOfDayWAT("2026-11-01"), endsAt: endOfDayWAT("2026-11-30") }, NOW), /expired/);
  assert.match(codeProblem({ ...good, usedCount: 5 }, NOW), /fully used/);
});

test("the last day is still open until the end of the day in Nigerian time", () => {
  assert.equal(codeProblem(good, new Date("2026-12-31T23:59:00+01:00")), "");
  assert.match(codeProblem(good, new Date("2027-01-01T00:00:30+01:00")), /expired/);
});

test("email label says which discount an order got", () => {
  assert.equal(discountLabel({ discountTotal: 0 }), "");
  assert.equal(discountLabel({ discountTotal: 500, discountCode: "FESTIVE" }), "code FESTIVE");
  assert.equal(discountLabel({ discountTotal: 500, discountCode: "", discountLists: ["Festive sale", "Boxing day"] }), "Festive sale, Boxing day");
});