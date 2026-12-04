// Price calculation for vendor discount lists and promo codes.
// Pure functions only: no database, no clock except the `now` you pass in.
// All money is whole naira, rounded the same way everywhere, never below zero.
//
// Rules (agreed with the owner):
//  - A discount list takes money off each unit of the products it covers.
//  - If a product sits in several running lists, the biggest saving wins;
//    they are never added together.
//  - A promo code covers the whole order. Only ONE kind of discount applies:
//    the shopper gets whichever leaves the lower cart price, never both.
//  - A code's minimum order is checked on the cart price AFTER list discounts.
//  - The delivery fee is never discounted.

export const MAX_PERCENT = 90;

// Nigeria is on WAT (UTC+1) all year, with no daylight saving.
const WAT_OFFSET = "+01:00";
export const startOfDayWAT = (ymd) => new Date(`${ymd}T00:00:00.000${WAT_OFFSET}`);
export const endOfDayWAT = (ymd) => new Date(`${ymd}T23:59:59.999${WAT_OFFSET}`);

// One use per email ignores capitals and spaces.
export const emailKey = (email) => String(email || "").toLowerCase().replace(/\s+/g, "");

// Codes are case-insensitive: stored and compared in capitals.
export const normalizeCode = (code) => String(code || "").trim().toUpperCase();

export const formatNaira = (n) => `\u20A6${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;

export function isRunning(item, now = new Date()) {
  if (!item || item.status !== "active") return false;
  const t = new Date(now).getTime();
  return t >= new Date(item.startsAt).getTime() && t <= new Date(item.endsAt).getTime();
}

// Whole naira off ONE unit priced `unit`.
export function unitDiscount(unit, { type, value }) {
  const price = Math.max(0, Math.round(Number(unit) || 0));
  const raw = type === "fixed" ? Math.round(Number(value) || 0) : Math.round((price * (Number(value) || 0)) / 100);
  return Math.min(price, Math.max(0, raw));
}

function covers(discount, productId) {
  if (discount.appliesTo === "all") return true;
  return (discount.productIds || []).some((id) => String(id) === String(productId));
}

// The best running list for one product, or null.
export function bestListFor(productId, unitPrice, discounts = [], now = new Date()) {
  let best = null;
  for (const d of discounts) {
    if (!isRunning(d, now) || !covers(d, productId)) continue;
    const amount = unitDiscount(unitPrice, d);
    if (amount > 0 && (!best || amount > best.amount)) {
      best = { amount, discountId: String(d._id ?? d.id ?? ""), name: d.name, type: d.type, value: d.value };
    }
  }
  return best;
}

// What a product card shows: new price, old price, badge text.
export function priceProduct(productId, unitPrice, discounts = [], now = new Date()) {
  const originalPrice = Math.max(0, Math.round(Number(unitPrice) || 0));
  const best = bestListFor(productId, originalPrice, discounts, now);
  if (!best) return { price: originalPrice, originalPrice, discountAmount: 0, badge: "" };
  const price = originalPrice - best.amount;
  const badge =
    best.type === "percent"
      ? `-${Math.round((best.amount / originalPrice) * 100)}%`
      : `${formatNaira(best.amount)} off`;
  return { price, originalPrice, discountAmount: best.amount, badge, discountId: best.discountId };
}

// The whole cart. `promo` is a PromoCode (or null); `deliveryFee` is untouched.
export function priceCart({ items, discounts = [], promo = null, deliveryFee = 0, now = new Date() }) {
  const lines = items.map((item) => {
    const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const originalUnit = Math.max(0, Math.round(Number(item.unitPrice) || 0));
    const best = bestListFor(item.productId, originalUnit, discounts, now);
    const listUnit = originalUnit - (best ? best.amount : 0);
    return {
      productId: String(item.productId),
      quantity,
      originalUnit,
      listUnit,
      listDiscountId: best ? best.discountId : "",
      listDiscountName: best ? best.name : "",
    };
  });

  const originalSubtotal = lines.reduce((s, l) => s + l.originalUnit * l.quantity, 0);
  const listSubtotal = lines.reduce((s, l) => s + l.listUnit * l.quantity, 0);

  let codeStatus = null; // inactive | below_minimum | not_better | applied
  let codeDiscount = 0;
  let shortBy = 0;
  let subtotal = listSubtotal;

  if (promo) {
    if (!isRunning(promo, now)) {
      codeStatus = "inactive";
    } else if (listSubtotal < (Number(promo.minOrder) || 0)) {
      codeStatus = "below_minimum";
      shortBy = Math.round(Number(promo.minOrder) - listSubtotal);
    } else {
      const raw =
        promo.type === "fixed"
          ? Math.round(Number(promo.value) || 0)
          : Math.round((originalSubtotal * (Number(promo.value) || 0)) / 100);
      codeDiscount = Math.min(originalSubtotal, Math.max(0, raw));
      const codeSubtotal = originalSubtotal - codeDiscount;
      if (codeSubtotal < listSubtotal) {
        codeStatus = "applied";
        subtotal = codeSubtotal;
      } else {
        codeStatus = "not_better";
        codeDiscount = 0;
      }
    }
  }

  const fee = Math.max(0, Math.round(Number(deliveryFee) || 0));
  const applied = codeStatus === "applied";
  const listNames = [...new Set(lines.filter((l) => l.listDiscountId).map((l) => l.listDiscountName))];

  return {
    lines,
    originalSubtotal,
    subtotal, // the amount the goods cost after the one discount that applies
    discountTotal: originalSubtotal - subtotal,
    deliveryFee: fee, // never discounted
    total: subtotal + fee,
    // What the order should remember about how the price was reached.
    discountSource: applied ? "code" : listSubtotal < originalSubtotal ? "list" : "none",
    appliedCode: applied ? normalizeCode(promo.code) : "",
    appliedLists: applied ? [] : listNames,
    codeStatus,
    codeShortBy: shortBy,
    // True only when the code really changed the price: this is what counts
    // as a use of the code.
    codeApplied: applied,
  };
}