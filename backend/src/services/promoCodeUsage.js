// Database side of discounts and promo codes: loading what is running,
// checking a typed code, and recording a use in one safe step.
// The price maths itself lives in pricing.js.
import Discount from "../models/Discount.js";
import PromoCode from "../models/PromoCode.js";
import PromoCodeUse from "../models/PromoCodeUse.js";
import { emailKey, normalizeCode } from "./pricing.js";

// Discount lists that are active and inside their dates right now.
export function loadRunningDiscounts(businessId, now = new Date()) {
  return Discount.find({
    businessId,
    status: "active",
    startsAt: { $lte: now },
    endsAt: { $gte: now },
  }).lean();
}

// The store's own code for what the shopper typed, or null.
export async function findPromo(businessId, rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) return null;
  return PromoCode.findOne({ businessId, code });
}

// Why a code cannot be used right now, as a sentence for the shopper.
// An empty string means it can. Pure: no database.
export function codeProblem(promo, now = new Date()) {
  if (!promo) return "That promo code isn't valid for this store.";
  if (promo.status === "paused") return "This promo code is paused right now.";
  if (promo.status === "ended") return "This promo code has ended.";
  const t = new Date(now).getTime();
  if (t < new Date(promo.startsAt).getTime()) return "This promo code isn't active yet.";
  if (t > new Date(promo.endsAt).getTime()) return "This promo code has expired.";
  if ((promo.usedCount || 0) >= promo.maxUses) return "This promo code has been fully used.";
  return "";
}

export async function alreadyUsedByEmail(promoCodeId, email) {
  return Boolean(await PromoCodeUse.exists({ promoCodeId, emailKey: emailKey(email) }));
}

async function undoCount(promoCodeId, discountAmount) {
  await PromoCode.updateOne({ _id: promoCodeId }, { $inc: { usedCount: -1, discountGiven: -discountAmount } });
}

// Records a use in one safe step, so two shoppers cannot take the last slot
// at the same moment and one email cannot use the same code twice:
//  1. take a slot only while usedCount is still below maxUses (one atomic update)
//  2. write the use row; its unique index (code + email) refuses a repeat
// Returns { ok: true, reservation } or { ok: false, message }.
export async function reserveCodeUse({ promo, email, orderReference, discountAmount, now = new Date() }) {
  const taken = await PromoCode.findOneAndUpdate(
    {
      _id: promo._id,
      status: "active",
      startsAt: { $lte: now },
      endsAt: { $gte: now },
      $expr: { $lt: ["$usedCount", "$maxUses"] },
    },
    { $inc: { usedCount: 1, discountGiven: discountAmount } },
    { new: true }
  );
  if (!taken) return { ok: false, message: "This promo code has just been fully used." };

  try {
    await PromoCodeUse.create({
      promoCodeId: promo._id,
      businessId: promo.businessId,
      emailKey: emailKey(email),
      orderReference,
      discountAmount,
    });
  } catch (err) {
    await undoCount(promo._id, discountAmount);
    if (err?.code === 11000) return { ok: false, message: "You've already used this promo code." };
    throw err;
  }
  return { ok: true, reservation: { promoCodeId: promo._id, emailKey: emailKey(email), discountAmount } };
}

// Only for an order that never got created (the receipt upload or the save
// failed). A use on a real order is never given back, not on cancel and not
// on rejection.
export async function rollbackCodeUse(reservation) {
  if (!reservation) return;
  await PromoCodeUse.deleteOne({ promoCodeId: reservation.promoCodeId, emailKey: reservation.emailKey });
  await undoCount(reservation.promoCodeId, reservation.discountAmount);
}

// Short text for emails: which discount the order got.
export function discountLabel(order) {
  if (!order || !(order.discountTotal > 0)) return "";
  if (order.discountCode) return `code ${order.discountCode}`;
  return (order.discountLists || []).join(", ");
}