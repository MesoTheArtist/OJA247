import mongoose from "mongoose";
import Discount from "../models/Discount.js";
import PromoCode from "../models/PromoCode.js";
import Product from "../models/Product.js";
import { priceCart, formatNaira } from "../services/pricing.js";
import {
  cleanDiscountInput,
  cleanCodeInput,
  parseWindow,
  stateOf,
  toYmdWAT,
} from "../services/discountInput.js";
import {
  loadRunningDiscounts,
  findPromo,
  codeProblem,
  alreadyUsedByEmail,
} from "../services/promoCodeUsage.js";

// Same rule as productController: the store's owner, or an admin.
function canManageBusiness(user, businessId) {
  return user.role === "admin" || user.businessId?.toString() === String(businessId);
}

const ok = (id) => mongoose.Types.ObjectId.isValid(id);

const shapeDiscount = (d) => ({
  ...d.toJSON(),
  state: stateOf(d),
  productCount: d.appliesTo === "selected" ? d.productIds.length : null,
});

const shapeCode = (c) => ({
  ...c.toJSON(),
  state: stateOf(c),
  usesLeft: Math.max(0, c.maxUses - c.usedCount),
});

// Every chosen product must belong to this store.
async function productsBelongTo(businessId, productIds) {
  if (productIds.length === 0) return true;
  const count = await Product.countDocuments({ _id: { $in: productIds }, businessId });
  return count === productIds.length;
}

// Loads a Discount or PromoCode and checks the caller manages its store.
async function loadOwned(Model, req, res) {
  if (!ok(req.params.id)) {
    res.status(400).json({ message: "Invalid id." });
    return null;
  }
  const doc = await Model.findById(req.params.id);
  if (!doc) {
    res.status(404).json({ message: "Not found." });
    return null;
  }
  if (!canManageBusiness(req.user, doc.businessId)) {
    res.status(403).json({ message: "Not authorized to manage this store." });
    return null;
  }
  return doc;
}

function guardBusiness(req, res, businessId) {
  if (!businessId || !ok(businessId)) {
    res.status(400).json({ message: "A valid store is required." });
    return false;
  }
  if (!canManageBusiness(req.user, businessId)) {
    res.status(403).json({ message: "Not authorized to manage this store." });
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Discount lists (vendor)
// ---------------------------------------------------------------------------

export const listDiscounts = async (req, res) => {
  try {
    if (!guardBusiness(req, res, req.params.businessId)) return;
    const rows = await Discount.find({ businessId: req.params.businessId }).sort({ createdAt: -1 });
    res.json(rows.map(shapeDiscount));
  } catch (error) {
    console.error("List discounts error:", error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

export const createDiscount = async (req, res) => {
  try {
    const businessId = req.body?.businessId;
    if (!guardBusiness(req, res, businessId)) return;

    const cleaned = cleanDiscountInput(req.body);
    if (cleaned.error) return res.status(400).json({ message: cleaned.error });
    if (!(await productsBelongTo(businessId, cleaned.data.productIds))) {
      return res.status(400).json({ message: "You can only choose products from your own store." });
    }

    const doc = await Discount.create({ businessId, ...cleaned.data });
    res.status(201).json(shapeDiscount(doc));
  } catch (error) {
    console.error("Create discount error:", error);
    res.status(400).json({ message: error.message });
  }
};

// Edit a discount, or pause / resume / end it. An ended discount is final.
export const updateDiscount = async (req, res) => {
  try {
    const doc = await loadOwned(Discount, req, res);
    if (!doc) return;
    if (doc.status === "ended") {
      return res.status(400).json({ message: "This discount has ended and can't be changed. Make a new one." });
    }
    const b = req.body || {};
    if (b.status !== undefined && !["active", "paused", "ended"].includes(b.status)) {
      return res.status(400).json({ message: "Status must be active, paused or ended." });
    }

    const cleaned = cleanDiscountInput({
      name: b.name ?? doc.name,
      type: b.type ?? doc.type,
      value: b.value ?? doc.value,
      appliesTo: b.appliesTo ?? doc.appliesTo,
      productIds: b.productIds ?? doc.productIds.map(String),
      startDate: b.startDate ?? toYmdWAT(doc.startsAt),
      endDate: b.endDate ?? toYmdWAT(doc.endsAt),
    });
    if (cleaned.error) return res.status(400).json({ message: cleaned.error });
    if (!(await productsBelongTo(doc.businessId, cleaned.data.productIds))) {
      return res.status(400).json({ message: "You can only choose products from your own store." });
    }

    doc.set(cleaned.data);
    if (b.status !== undefined) doc.status = b.status;
    await doc.save();
    res.json(shapeDiscount(doc));
  } catch (error) {
    console.error("Update discount error:", error);
    res.status(400).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------------
// Promo codes (vendor)
// ---------------------------------------------------------------------------

export const listCodes = async (req, res) => {
  try {
    if (!guardBusiness(req, res, req.params.businessId)) return;
    const rows = await PromoCode.find({ businessId: req.params.businessId }).sort({ createdAt: -1 });
    res.json(rows.map(shapeCode));
  } catch (error) {
    console.error("List promo codes error:", error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

export const createCode = async (req, res) => {
  try {
    const businessId = req.body?.businessId;
    if (!guardBusiness(req, res, businessId)) return;

    const cleaned = cleanCodeInput(req.body);
    if (cleaned.error) return res.status(400).json({ message: cleaned.error });

    const doc = await PromoCode.create({ businessId, ...cleaned.data });
    res.status(201).json(shapeCode(doc));
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: "You already have a code with that name. Pick another." });
    }
    console.error("Create promo code error:", error);
    res.status(400).json({ message: error.message });
  }
};

// A code's name, type and value never change once made (people may already
// have seen them). A vendor can pause, resume or end it, move the end date,
// raise the use limit, or change the minimum order.
export const updateCode = async (req, res) => {
  try {
    const doc = await loadOwned(PromoCode, req, res);
    if (!doc) return;
    if (doc.status === "ended") {
      return res.status(400).json({ message: "This code has ended and can't be changed. Make a new one." });
    }
    const b = req.body || {};

    if (b.status !== undefined) {
      if (!["active", "paused", "ended"].includes(b.status)) {
        return res.status(400).json({ message: "Status must be active, paused or ended." });
      }
      doc.status = b.status;
    }
    if (b.endDate !== undefined) {
      const w = parseWindow({ startDate: toYmdWAT(doc.startsAt), endDate: b.endDate });
      if (w.error) return res.status(400).json({ message: w.error });
      doc.endsAt = w.endsAt;
    }
    if (b.maxUses !== undefined) {
      const n = Number(b.maxUses);
      if (!Number.isInteger(n) || n < 1) return res.status(400).json({ message: "Enter a whole number of uses." });
      if (n < doc.usedCount) {
        return res.status(400).json({ message: `This code has already been used ${doc.usedCount} times, so the limit can't go below that.` });
      }
      doc.maxUses = n;
    }
    if (b.minOrder !== undefined) {
      const n = b.minOrder === "" || b.minOrder === null ? 0 : Number(b.minOrder);
      if (!Number.isInteger(n) || n < 0) return res.status(400).json({ message: "The minimum order must be a whole naira amount." });
      doc.minOrder = n;
    }
    await doc.save();
    res.json(shapeCode(doc));
  } catch (error) {
    console.error("Update promo code error:", error);
    res.status(400).json({ message: error.message });
  }
};

// ---------------------------------------------------------------------------
// Price preview for checkout (public)
// ---------------------------------------------------------------------------

// POST /api/discounts/preview   body: { items: [{ productId, quantity }], promoCode?, email? }
// Shows what the discounts and code would take off, using the same rules and
// the same pricing function as placing the order. It records nothing and
// leaves delivery out: the order total is this subtotal plus delivery.
export const previewCart = async (req, res) => {
  try {
    const { items, promoCode, email } = req.body || {};
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return res.status(400).json({ message: "Your cart is empty." });
    }
    const wanted = new Map();
    for (const item of items) {
      const quantity = Number(item?.quantity);
      if (!ok(item?.productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return res.status(400).json({ message: "Something in your cart is not valid." });
      }
      wanted.set(String(item.productId), (wanted.get(String(item.productId)) || 0) + quantity);
    }
    const products = await Product.find({ _id: { $in: [...wanted.keys()] } });
    if (products.length !== wanted.size) {
      return res.status(400).json({ message: "One of the products in your cart is no longer available." });
    }
    const storeIds = new Set(products.map((p) => String(p.businessId)));
    if (storeIds.size > 1) {
      return res.status(400).json({ message: "An order can only include items from one store." });
    }
    const businessId = [...storeIds][0];

    const now = new Date();
    const discounts = await loadRunningDiscounts(businessId, now);

    let promo = null;
    let invalidMessage = "";
    if (String(promoCode || "").trim()) {
      promo = await findPromo(businessId, promoCode);
      invalidMessage = codeProblem(promo, now);
      if (!invalidMessage && email && (await alreadyUsedByEmail(promo._id, email))) {
        invalidMessage = "You've already used this promo code.";
      }
      if (invalidMessage) promo = null;
    }

    const priced = priceCart({
      items: products.map((p) => ({ productId: String(p._id), unitPrice: p.price, quantity: wanted.get(String(p._id)) })),
      discounts,
      promo,
      deliveryFee: 0,
      now,
    });

    let codeStatus = priced.codeStatus;
    let codeMessage = "";
    if (invalidMessage) {
      codeStatus = "invalid";
      codeMessage = invalidMessage;
    } else if (codeStatus === "applied") {
      codeMessage = `You saved ${formatNaira(priced.discountTotal)} with code ${priced.appliedCode}`;
    } else if (codeStatus === "not_better") {
      codeMessage = "Your sale prices already save more than this code, so the code isn't needed.";
    } else if (codeStatus === "below_minimum") {
      codeMessage = `Add ${formatNaira(priced.codeShortBy)} more to use this code.`;
    }

    res.json({
      originalSubtotal: priced.originalSubtotal,
      discountTotal: priced.discountTotal,
      subtotal: priced.subtotal,
      discountSource: priced.discountSource,
      appliedCode: priced.appliedCode,
      appliedLists: priced.appliedLists,
      codeStatus,
      codeMessage,
      lines: priced.lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        originalUnit: l.originalUnit,
        listUnit: l.listUnit,
      })),
    });
  } catch (error) {
    console.error("Preview cart error:", error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};