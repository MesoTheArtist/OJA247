// Adds the price a shopper actually pays to product responses.
// `price` is never changed (vendors edit it, so it must stay the full price).
// New fields: salePrice, onSale, discountBadge.
import Discount from "../models/Discount.js";
import { priceProduct } from "./pricing.js";

export const businessIdOf = (p) => String(p?.businessId?._id || p?.businessId || "");

// Pure: products are plain objects, discountsByBusiness maps businessId -> list.
export function applySalePrices(products, discountsByBusiness, now = new Date()) {
  return products.map((p) => {
    const r = priceProduct(p._id, p.price, discountsByBusiness.get(businessIdOf(p)) || [], now);
    return { ...p, salePrice: r.price, onSale: r.discountAmount > 0, discountBadge: r.badge };
  });
}

export async function attachSalePrices(products, now = new Date()) {
  // toJSON is what res.json would have used, so the output shape is unchanged.
  const list = products.map((p) => (typeof p.toJSON === "function" ? p.toJSON() : p));
  const ids = [...new Set(list.map(businessIdOf).filter(Boolean))];
  const discounts = ids.length
    ? await Discount.find({
        businessId: { $in: ids },
        status: "active",
        startsAt: { $lte: now },
        endsAt: { $gte: now },
      }).lean()
    : [];
  const byBusiness = new Map();
  for (const d of discounts) {
    const key = String(d.businessId);
    if (!byBusiness.has(key)) byBusiness.set(key, []);
    byBusiness.get(key).push(d);
  }
  return applySalePrices(list, byBusiness, now);
}