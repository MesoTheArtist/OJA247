// "Deals": products with a sale running right now, for a Deals row and an On sale
// filter. Prices come from the same functions as every other product response,
// so a deal can never show a price that checkout would not charge.
import Discount from "../models/Discount.js";
import { priceProduct } from "./pricing.js";
import { applySalePrices, businessIdOf } from "./productPricing.js";

// The running discounts of every store, grouped by store id.
export async function loadRunningDiscounts(now = new Date()) {
  const rows = await Discount.find({
    status: "active",
    startsAt: { $lte: now },
    endsAt: { $gte: now },
  }).lean();
  const byBusiness = new Map();
  for (const d of rows) {
    const key = String(d.businessId);
    if (!byBusiness.has(key)) byBusiness.set(key, []);
    byBusiness.get(key).push(d);
  }
  return byBusiness;
}

// When the sale on this product ends: the end of the discount that gives the lowest price.
export function saleEndsAtFor(product, discounts, now = new Date()) {
  let best = null;
  for (const d of discounts) {
    const r = priceProduct(product._id, product.price, [d], now);
    if (r.discountAmount > 0 && (best === null || r.price < best.price)) {
      best = { price: r.price, endsAt: d.endsAt };
    }
  }
  return best ? best.endsAt : null;
}

// Pure: products are plain objects, discountsByBusiness maps store id -> running discounts.
// sort "saving" puts the biggest saving first; "ending" puts the soonest-ending sale first.
export function buildDeals(products, discountsByBusiness, { now = new Date(), sort = "saving", limit = 12 } = {}) {
  const deals = [];
  for (const p of applySalePrices(products, discountsByBusiness, now)) {
    if (!p.onSale || p.inStock === false) continue;
    const discounts = discountsByBusiness.get(businessIdOf(p)) || [];
    deals.push({ ...p, saleEndsAt: saleEndsAtFor(p, discounts, now) });
  }
  const savingShare = (p) => (p.price > 0 ? (p.price - p.salePrice) / p.price : 0);
  const endsAt = (p) => (p.saleEndsAt ? new Date(p.saleEndsAt).getTime() : Infinity);
  deals.sort(
    sort === "ending"
      ? (a, b) => endsAt(a) - endsAt(b) || savingShare(b) - savingShare(a)
      : (a, b) => savingShare(b) - savingShare(a) || endsAt(a) - endsAt(b)
  );
  return deals.slice(0, limit);
}