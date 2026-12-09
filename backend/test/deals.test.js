import test from "node:test";
import assert from "node:assert/strict";
import { buildDeals } from "../src/services/deals.js";

const now = new Date("2026-12-10T12:00:00.000Z");
const hours = (n) => new Date(now.getTime() + n * 3600 * 1000);

const product = (id, extra = {}) => ({ _id: id, businessId: "b1", name: id, price: 10000, inStock: true, ...extra });

const discount = (id, percent, endsInHours, extra = {}) => ({
  _id: id,
  businessId: "b1",
  type: "percent",
  value: percent,
  appliesTo: "all",
  productIds: [],
  status: "active",
  startsAt: hours(-1),
  endsAt: hours(endsInHours),
  ...extra,
});

const running = (...list) => new Map([["b1", list]]);

test("only products with a running sale are returned", () => {
  const products = [product("p1"), product("p2")];
  const d = discount("d1", 10, 2, { appliesTo: "selected", productIds: ["p1"] });
  const deals = buildDeals(products, running(d), { now });
  assert.deepEqual(deals.map((p) => p._id), ["p1"]);
  assert.equal(deals[0].onSale, true);
  assert.equal(deals[0].salePrice, 9000);
  assert.equal(deals[0].price, 10000);
});

test("saleEndsAt is the end of the discount that gives the lowest price", () => {
  const small = discount("d1", 10, 2);
  const big = discount("d2", 20, 3);
  const [deal] = buildDeals([product("p1")], running(small, big), { now });
  assert.equal(deal.salePrice, 8000);
  assert.equal(new Date(deal.saleEndsAt).getTime(), big.endsAt.getTime());
});

test("the default order is the biggest saving first, and ending puts the soonest first", () => {
  const products = [product("p1"), product("p2")];
  const d1 = discount("d1", 10, 1, { appliesTo: "selected", productIds: ["p1"] });
  const d2 = discount("d2", 30, 5, { appliesTo: "selected", productIds: ["p2"] });
  assert.deepEqual(buildDeals(products, running(d1, d2), { now }).map((p) => p._id), ["p2", "p1"]);
  assert.deepEqual(buildDeals(products, running(d1, d2), { now, sort: "ending" }).map((p) => p._id), ["p1", "p2"]);
});

test("out of stock products are left out", () => {
  const products = [product("p1"), product("p2", { inStock: false })];
  const deals = buildDeals(products, running(discount("d1", 10, 2)), { now });
  assert.deepEqual(deals.map((p) => p._id), ["p1"]);
});

test("the limit keeps only the first few", () => {
  const products = [product("p1"), product("p2"), product("p3")];
  const deals = buildDeals(products, running(discount("d1", 10, 2)), { now, limit: 2 });
  assert.equal(deals.length, 2);
});

test("with no running discounts there are no deals", () => {
  assert.deepEqual(buildDeals([product("p1")], new Map(), { now }), []);
});